import 'server-only';
import type {
  DeployProviderHealth,
  VercelDeploymentItem,
  VercelDeploymentState,
  VercelProjectSummary,
  VercelStatusResponse,
} from './types';

const VERCEL_API_BASE = 'https://api.vercel.com';
const DEFAULT_VERCEL_TEAM_ID = 'team_Rpq9GnryJzNSumR19JDInMij';
const CACHE_TTL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_PROJECTS = 12;
const DEPLOYMENTS_PER_PROJECT = 5;

interface CacheEntry {
  data: VercelStatusResponse;
  expiresAt: number;
}

let vercelCache: CacheEntry | null = null;

interface RawVercelDeployment {
  uid?: string;
  id?: string;
  state?: string;
  readyState?: string;
  target?: string | null;
  url?: string | null;
  inspectorUrl?: string | null;
  created?: number;
  createdAt?: number;
  meta?: Record<string, string | undefined>;
}

interface RawVercelProject {
  id: string;
  name: string;
  framework?: string | null;
  targets?: {
    production?: RawVercelDeployment & { alias?: string[] };
  };
  latestDeployments?: RawVercelDeployment[];
}

function normalizeState(raw?: string | null): VercelDeploymentState {
  const upper = (raw ?? '').toUpperCase();
  if (
    upper === 'READY' ||
    upper === 'BUILDING' ||
    upper === 'INITIALIZING' ||
    upper === 'QUEUED' ||
    upper === 'ERROR' ||
    upper === 'CANCELED'
  ) {
    return upper;
  }
  return 'UNKNOWN';
}

function normalizeUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? trimmed
    : `https://${trimmed}`;
}

function mapDeployment(raw: RawVercelDeployment): VercelDeploymentItem {
  const meta = raw.meta ?? {};
  const rawMessage =
    meta.githubCommitMessage ??
    meta.gitlabCommitMessage ??
    meta.bitbucketCommitMessage ??
    meta.gitCommitMessage ??
    null;
  const commitMessage = rawMessage ? rawMessage.split('\n')[0].trim() : null;
  const commitBranch =
    meta.githubCommitRef ??
    meta.gitlabCommitRef ??
    meta.bitbucketCommitRef ??
    meta.gitCommitRef ??
    null;
  const fullSha =
    meta.githubCommitSha ??
    meta.gitlabCommitSha ??
    meta.bitbucketCommitSha ??
    meta.gitCommitSha ??
    null;

  const createdMs = raw.created ?? raw.createdAt ?? Date.now();

  return {
    id: raw.uid ?? raw.id ?? `${createdMs}`,
    state: normalizeState(raw.readyState ?? raw.state),
    target: raw.target ?? null,
    url: normalizeUrl(raw.url),
    inspectorUrl: normalizeUrl(raw.inspectorUrl),
    createdAt: new Date(createdMs).toISOString(),
    commitMessage,
    commitBranch,
    commitSha: fullSha ? fullSha.slice(0, 7) : null,
  };
}

async function vercelFetch<T>(
  path: string,
  token: string,
  teamId: string | null,
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const url = new URL(`${VERCEL_API_BASE}${path}`);
  if (teamId) {
    url.searchParams.set('teamId', teamId);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      let message = `Vercel API returned HTTP ${response.status}`;
      try {
        const body = (await response.json()) as { error?: { message?: string } };
        if (body?.error?.message) {
          message = body.error.message;
        }
      } catch {
        // ignore non-JSON body
      }
      return { ok: false, status: response.status, message };
    }

    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      message: isAbort ? 'Vercel API request timed out' : 'Unable to reach Vercel API',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

function computeVercelHealth(projects: VercelProjectSummary[]): DeployProviderHealth {
  let hasBuilding = false;
  for (const project of projects) {
    const state = project.latestProduction?.state ?? project.recentDeployments[0]?.state;
    if (state === 'ERROR') return 'error';
    if (state === 'BUILDING' || state === 'INITIALIZING' || state === 'QUEUED') {
      hasBuilding = true;
    }
  }
  return hasBuilding ? 'building' : 'ok';
}

export async function getVercelStatus(forceRefresh = false): Promise<VercelStatusResponse> {
  const token = process.env.VERCEL_TOKEN?.trim();
  const explicitTeamId = process.env.VERCEL_TEAM_ID?.trim() || null;
  let activeTeamId: string | null = explicitTeamId ?? DEFAULT_VERCEL_TEAM_ID;

  if (!token) {
    return {
      configured: false,
      teamId: activeTeamId,
      projects: [],
      health: 'unconfigured',
      error: null,
      syncedAt: new Date().toISOString(),
    };
  }

  if (!forceRefresh && vercelCache && vercelCache.expiresAt > Date.now()) {
    return vercelCache.data;
  }

  let projectsRes = await vercelFetch<{ projects?: RawVercelProject[] }>(
    `/v9/projects?limit=${MAX_PROJECTS}`,
    token,
    activeTeamId,
  );

  // If the default team fails with 403/404 and VERCEL_TEAM_ID was not explicitly set, retry unscoped
  if (
    !projectsRes.ok &&
    !explicitTeamId &&
    (projectsRes.status === 403 || projectsRes.status === 404)
  ) {
    activeTeamId = null;
    projectsRes = await vercelFetch<{ projects?: RawVercelProject[] }>(
      `/v9/projects?limit=${MAX_PROJECTS}`,
      token,
      null,
    );
  }

  if (!projectsRes.ok) {
    return {
      configured: true,
      teamId: activeTeamId,
      projects: vercelCache?.data.projects ?? [],
      health: 'error',
      error: projectsRes.message,
      syncedAt: new Date().toISOString(),
    };
  }

  const rawProjects = (projectsRes.data.projects ?? []).slice(0, MAX_PROJECTS);

  const projects = await mapWithConcurrency(rawProjects, 4, async (rawProject) => {
    const depRes = await vercelFetch<{ deployments?: RawVercelDeployment[] }>(
      `/v6/deployments?projectId=${encodeURIComponent(rawProject.id)}&limit=${DEPLOYMENTS_PER_PROJECT}`,
      token,
      activeTeamId,
    );

    const recentDeployments = depRes.ok
      ? (depRes.data.deployments ?? []).slice(0, DEPLOYMENTS_PER_PROJECT).map(mapDeployment)
      : (rawProject.latestDeployments ?? []).slice(0, DEPLOYMENTS_PER_PROJECT).map(mapDeployment);

    const latestProdFromRecent = recentDeployments.find((d) => d.target === 'production') ?? null;
    const latestProdFromProject = rawProject.targets?.production
      ? mapDeployment({ ...rawProject.targets.production, target: 'production' })
      : null;

    const latestProduction = latestProdFromRecent ?? latestProdFromProject ?? recentDeployments[0] ?? null;

    const primaryAlias = rawProject.targets?.production?.alias?.[0] ?? null;
    const productionUrl =
      normalizeUrl(primaryAlias) ?? latestProduction?.url ?? null;

    return {
      id: rawProject.id,
      name: rawProject.name,
      framework: rawProject.framework ?? null,
      productionUrl,
      latestProduction,
      recentDeployments,
    } satisfies VercelProjectSummary;
  });

  // Sort projects by most recent deployment timestamp descending
  projects.sort((a, b) => {
    const aTime = Date.parse(a.recentDeployments[0]?.createdAt ?? a.latestProduction?.createdAt ?? '0');
    const bTime = Date.parse(b.recentDeployments[0]?.createdAt ?? b.latestProduction?.createdAt ?? '0');
    return bTime - aTime;
  });

  const payload: VercelStatusResponse = {
    configured: true,
    teamId: activeTeamId,
    projects,
    health: computeVercelHealth(projects),
    error: null,
    syncedAt: new Date().toISOString(),
  };

  vercelCache = {
    data: payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return payload;
}
