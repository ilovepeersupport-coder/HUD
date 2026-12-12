import 'server-only';
import type { UptimeProbeResult, UptimeStatus, UptimeStatusResponse } from './types';

const DEFAULT_TARGETS = 'Tabwyn Site|https://tabwyn.com,Tabwyn EHR|https://app.tabwyn.com';
const PROBE_TIMEOUT_MS = 8_000;
const DEGRADED_LATENCY_MS = 2_500;
const CACHE_TTL_MS = 20_000;

interface ParsedTarget {
  name: string;
  url: string;
  host: string;
}

interface CacheEntry {
  data: UptimeStatusResponse;
  expiresAt: number;
}

let uptimeCache: CacheEntry | null = null;

function parseTargets(): ParsedTarget[] {
  const raw = process.env.UPTIME_TARGETS?.trim() || DEFAULT_TARGETS;
  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  const parsed: ParsedTarget[] = [];

  for (const entry of entries) {
    const pipeIdx = entry.indexOf('|');
    const rawName = pipeIdx >= 0 ? entry.slice(0, pipeIdx).trim() : '';
    const rawUrl = pipeIdx >= 0 ? entry.slice(pipeIdx + 1).trim() : entry;

    try {
      const urlObj = new URL(rawUrl);
      if (urlObj.protocol !== 'https:' && urlObj.protocol !== 'http:') continue;
      parsed.push({
        name: rawName || urlObj.hostname,
        url: urlObj.toString(),
        host: urlObj.hostname,
      });
    } catch {
      // Skip malformed target entries safely
    }
  }

  return parsed.length > 0
    ? parsed
    : [
        { name: 'Tabwyn Site', url: 'https://tabwyn.com', host: 'tabwyn.com' },
        { name: 'Tabwyn EHR', url: 'https://app.tabwyn.com', host: 'app.tabwyn.com' },
      ];
}

function classifyResponse(statusCode: number, latencyMs: number): UptimeStatus {
  if (statusCode >= 500) return 'DOWN';
  if (statusCode >= 400) return 'DEGRADED';
  if (latencyMs >= DEGRADED_LATENCY_MS) return 'DEGRADED';
  return 'UP';
}

async function runSingleRequest(
  url: string,
  method: 'HEAD' | 'GET',
  timeoutMs: number,
): Promise<{ statusCode: number; latencyMs: number }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1_000, timeoutMs));
  const start = performance.now();

  try {
    const response = await fetch(url, {
      method,
      redirect: 'follow',
      cache: 'no-store',
      headers: {
        'User-Agent': 'TabletRx-HUD-Uptime/2.0',
      },
      signal: controller.signal,
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));

    // Release body immediately so GET fallback stays lightweight
    if (response.body) {
      await response.body.cancel().catch(() => undefined);
    }

    return { statusCode: response.status, latencyMs };
  } finally {
    clearTimeout(timeout);
  }
}

async function probeTarget(target: ParsedTarget): Promise<UptimeProbeResult> {
  const overallStart = performance.now();
  const checkedAt = new Date().toISOString();

  // Attempt HEAD first; fall back to GET on 405/403/501/400 or non-timeout transport failure
  try {
    const headResult = await runSingleRequest(target.url, 'HEAD', PROBE_TIMEOUT_MS);
    const shouldFallbackToGet =
      headResult.statusCode === 405 ||
      headResult.statusCode === 501 ||
      headResult.statusCode === 403 ||
      headResult.statusCode === 400;

    if (!shouldFallbackToGet) {
      return {
        name: target.name,
        url: target.url,
        host: target.host,
        status: classifyResponse(headResult.statusCode, headResult.latencyMs),
        statusCode: headResult.statusCode,
        latencyMs: headResult.latencyMs,
        method: 'HEAD',
        checkedAt,
        error: null,
      };
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    if (isAbort) {
      return {
        name: target.name,
        url: target.url,
        host: target.host,
        status: 'DOWN',
        statusCode: null,
        latencyMs: Math.round(performance.now() - overallStart),
        method: 'HEAD',
        checkedAt,
        error: `Timed out after ${PROBE_TIMEOUT_MS / 1000}s`,
      };
    }
    // Fall through to GET fallback on non-timeout HEAD error
  }

  const remainingMs = Math.max(2_000, PROBE_TIMEOUT_MS - (performance.now() - overallStart));
  try {
    const getResult = await runSingleRequest(target.url, 'GET', remainingMs);
    return {
      name: target.name,
      url: target.url,
      host: target.host,
      status: classifyResponse(getResult.statusCode, getResult.latencyMs),
      statusCode: getResult.statusCode,
      latencyMs: getResult.latencyMs,
      method: 'GET',
      checkedAt,
      error: null,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      name: target.name,
      url: target.url,
      host: target.host,
      status: 'DOWN',
      statusCode: null,
      latencyMs: Math.round(performance.now() - overallStart),
      method: 'GET',
      checkedAt,
      error: isAbort
        ? `Timed out after ${PROBE_TIMEOUT_MS / 1000}s`
        : err instanceof Error
          ? err.message
          : 'Connection failed',
    };
  }
}

export async function getUptimeStatus(forceRefresh = false): Promise<UptimeStatusResponse> {
  if (!forceRefresh && uptimeCache && uptimeCache.expiresAt > Date.now()) {
    return uptimeCache.data;
  }

  const targets = parseTargets();
  const probes = await Promise.all(targets.map(probeTarget));

  const health: UptimeStatusResponse['health'] = probes.some((p) => p.status === 'DOWN')
    ? 'down'
    : probes.some((p) => p.status === 'DEGRADED')
      ? 'degraded'
      : 'up';

  const payload: UptimeStatusResponse = {
    probes,
    health,
    checkedAt: new Date().toISOString(),
  };

  uptimeCache = {
    data: payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return payload;
}
