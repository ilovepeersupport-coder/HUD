import 'server-only';
import type {
  CloudflarePagesDeploymentSummary,
  CloudflarePagesProjectSummary,
  CloudflareStatusResponse,
  CloudflareWorkerSummary,
  CloudflareZoneSummary,
  DeployProviderHealth,
} from './types';

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const CACHE_TTL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;

interface CacheEntry {
  data: CloudflareStatusResponse;
  expiresAt: number;
}

let cfCache: CacheEntry | null = null;

interface CfEnvelope<T> {
  success: boolean;
  result?: T;
  errors?: Array<{ code?: number; message?: string }>;
}

interface RawCfZone {
  id: string;
  name: string;
  status: string;
  paused?: boolean;
  plan?: { name?: string };
  account?: { id?: string; name?: string };
}

interface RawCfAccount {
  id: string;
  name: string;
}

interface RawCfWorker {
  id: string;
  modified_on?: string | null;
  created_on?: string | null;
}

interface RawCfPagesDeployment {
  id?: string;
  environment?: string | null;
  url?: string | null;
  created_on?: string | null;
  latest_stage?: {
    name?: string;
    status?: string;
  };
  deployment_trigger?: {
    metadata?: {
      branch?: string;
      commit_message?: string;
    };
  };
}

interface RawCfPagesProject {
  name: string;
  subdomain?: string | null;
  production_branch?: string | null;
  latest_deployment?: RawCfPagesDeployment | null;
  canonical_deployment?: RawCfPagesDeployment | null;
}

type CfFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; permissionDenied: boolean; status: number; message: string };

async function cfFetch<T>(path: string, token: string): Promise<CfFetchResult<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${CF_API_BASE}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => null)) as CfEnvelope<T> | null;
    const firstError = body?.errors?.[0];
    const message =
      firstError?.message || `Cloudflare API returned HTTP ${response.status}`;

    const permissionDenied =
      response.status === 401 ||
      response.status === 403 ||
      firstError?.code === 10000 ||
      firstError?.code === 9109 ||
      message.toLowerCase().includes('authentication') ||
      message.toLowerCase().includes('permission') ||
      message.toLowerCase().includes('unauthorized');

    if (!response.ok || !body?.success) {
      return { ok: false, permissionDenied, status: response.status, message };
    }

    return { ok: true, data: body.result as T };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      permissionDenied: false,
      status: isAbort ? 504 : 502,
      message: isAbort ? 'Cloudflare API request timed out' : 'Unable to reach Cloudflare API',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function mapPagesDeployment(raw: RawCfPagesDeployment | null | undefined): CloudflarePagesDeploymentSummary | null {
  if (!raw || !raw.id) return null;
  const stageStatus = raw.latest_stage?.status?.toUpperCase() || 'UNKNOWN';
  const commitMsg = raw.deployment_trigger?.metadata?.commit_message ?? null;
  return {
    id: raw.id,
    environment: raw.environment ?? null,
    status: stageStatus,
    url: raw.url ?? null,
    createdAt: raw.created_on ?? null,
    commitMessage: commitMsg ? commitMsg.split('\n')[0].trim() : null,
    branch: raw.deployment_trigger?.metadata?.branch ?? null,
  };
}

function computeCloudflareHealth(
  zones: CloudflareZoneSummary[],
  pages: CloudflarePagesProjectSummary[],
  warnings: string[],
  fatalError: string | null,
): DeployProviderHealth {
  if (fatalError) return 'error';
  const hasFailedPage = pages.some((p) => {
    const st = p.latestDeployment?.status?.toUpperCase();
    return st === 'FAILURE' || st === 'FAILED' || st === 'ERROR';
  });
  if (hasFailedPage) return 'error';

  const hasActiveBuild = pages.some((p) => {
    const st = p.latestDeployment?.status?.toUpperCase();
    return st === 'ACTIVE' || st === 'IDLE' || st === 'BUILDING';
  });
  if (hasActiveBuild) return 'building';

  const hasInactiveZone = zones.some((z) => z.status !== 'active' || z.paused);
  if (hasInactiveZone || warnings.length > 0) return 'degraded';

  return 'ok';
}

export async function getCloudflareStatus(forceRefresh = false): Promise<CloudflareStatusResponse> {
  const token = process.env.CF_API_TOKEN?.trim();
  const explicitAccountId = process.env.CF_ACCOUNT_ID?.trim() || null;

  if (!token) {
    return {
      configured: false,
      accountId: explicitAccountId,
      accountName: null,
      zones: [],
      workers: [],
      pages: [],
      permissions: {
        zones: 'skipped',
        workers: 'skipped',
        pages: 'skipped',
        accounts: 'skipped',
      },
      warnings: [],
      health: 'unconfigured',
      error: null,
      syncedAt: new Date().toISOString(),
    };
  }

  if (!forceRefresh && cfCache && cfCache.expiresAt > Date.now()) {
    return cfCache.data;
  }

  const warnings: string[] = [];
  const permissions: CloudflareStatusResponse['permissions'] = {
    zones: 'skipped',
    workers: 'skipped',
    pages: 'skipped',
    accounts: explicitAccountId ? 'ok' : 'skipped',
  };

  // Fetch zones and (if needed) accounts in parallel
  const [zonesRes, accountsRes] = await Promise.all([
    cfFetch<RawCfZone[]>('/zones?per_page=25', token),
    explicitAccountId
      ? Promise.resolve<CfFetchResult<RawCfAccount[]> | null>(null)
      : cfFetch<RawCfAccount[]>('/accounts?per_page=5', token),
  ]);

  let zones: CloudflareZoneSummary[] = [];
  let inferredAccountId: string | null = explicitAccountId;
  let accountName: string | null = null;

  if (zonesRes.ok) {
    permissions.zones = 'ok';
    const rawZones = Array.isArray(zonesRes.data) ? zonesRes.data : [];
    zones = rawZones.map((z) => ({
      id: z.id,
      name: z.name,
      status: z.status,
      plan: z.plan?.name ?? null,
      paused: Boolean(z.paused),
    }));
    if (!inferredAccountId && rawZones[0]?.account?.id) {
      inferredAccountId = rawZones[0].account.id;
      accountName = rawZones[0].account.name ?? null;
    }
  } else {
    permissions.zones = zonesRes.permissionDenied ? 'denied' : 'error';
    warnings.push(
      zonesRes.permissionDenied
        ? 'Zones unavailable — grant Zone:Read scope on CF_API_TOKEN.'
        : `Zones check failed: ${zonesRes.message}`,
    );
  }

  if (accountsRes) {
    if (accountsRes.ok) {
      permissions.accounts = 'ok';
      const firstAccount = Array.isArray(accountsRes.data) ? accountsRes.data[0] : undefined;
      if (firstAccount?.id) {
        inferredAccountId = firstAccount.id;
        accountName = firstAccount.name ?? accountName;
      }
    } else {
      permissions.accounts = accountsRes.permissionDenied ? 'denied' : 'error';
      if (!inferredAccountId) {
        warnings.push(
          accountsRes.permissionDenied
            ? 'Account discovery denied — set CF_ACCOUNT_ID or grant Account Settings:Read.'
            : `Account lookup failed: ${accountsRes.message}`,
        );
      }
    }
  }

  let workers: CloudflareWorkerSummary[] = [];
  let pages: CloudflarePagesProjectSummary[] = [];

  if (inferredAccountId) {
    const encodedAccount = encodeURIComponent(inferredAccountId);
    const [workersRes, pagesRes] = await Promise.all([
      cfFetch<RawCfWorker[]>(`/accounts/${encodedAccount}/workers/scripts`, token),
      cfFetch<RawCfPagesProject[]>(`/accounts/${encodedAccount}/pages/projects`, token),
    ]);

    if (workersRes.ok) {
      permissions.workers = 'ok';
      const rawWorkers = Array.isArray(workersRes.data) ? workersRes.data : [];
      workers = rawWorkers.slice(0, 15).map((w) => ({
        id: w.id,
        name: w.id,
        modifiedOn: w.modified_on ?? null,
        createdOn: w.created_on ?? null,
      }));
    } else {
      permissions.workers = workersRes.permissionDenied ? 'denied' : 'error';
      warnings.push(
        workersRes.permissionDenied
          ? 'Workers unavailable — grant Workers Scripts:Read scope.'
          : `Workers check failed: ${workersRes.message}`,
      );
    }

    if (pagesRes.ok) {
      permissions.pages = 'ok';
      const rawPages = Array.isArray(pagesRes.data) ? pagesRes.data : [];
      pages = rawPages.slice(0, 15).map((p) => ({
        name: p.name,
        subdomain: p.subdomain ?? null,
        productionBranch: p.production_branch ?? null,
        latestDeployment: mapPagesDeployment(p.latest_deployment ?? p.canonical_deployment),
      }));
    } else {
      permissions.pages = pagesRes.permissionDenied ? 'denied' : 'error';
      warnings.push(
        pagesRes.permissionDenied
          ? 'Pages unavailable — grant Cloudflare Pages:Read scope.'
          : `Pages check failed: ${pagesRes.message}`,
      );
    }
  }

  const allFailed =
    permissions.zones !== 'ok' &&
    permissions.workers !== 'ok' &&
    permissions.pages !== 'ok';

  const fatalError = allFailed
    ? warnings[0] ?? 'Cloudflare API token could not access zones, workers, or pages.'
    : null;

  const payload: CloudflareStatusResponse = {
    configured: true,
    accountId: inferredAccountId,
    accountName,
    zones,
    workers,
    pages,
    permissions,
    warnings,
    health: computeCloudflareHealth(zones, pages, warnings, fatalError),
    error: fatalError,
    syncedAt: new Date().toISOString(),
  };

  cfCache = {
    data: payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return payload;
}
