import 'server-only';
import {
  getHudRedis,
  getHudStorageMode,
  HISTORY_WRITE_MIN_MS,
  readCappedList,
  STORE_LIST_CAP,
  STORE_TTL_SECONDS,
  type StorageMode,
} from '@/lib/hud/redis';
import type { HistoryPoint, HistoryResponse, HudAlert, TimelineItem } from '@/lib/hud/types';

export type { StorageMode };

const UPTIME_KEY_PREFIX = 'hud:history:uptime:';
const UPTIME_META_PREFIX = 'hud:history:uptime:meta:';
const VERCEL_KEY = 'hud:history:vercel';
const VERCEL_META_KEY = 'hud:history:vercel:meta';
const ALERTS_STATE_KEY = 'hud:alerts:state';
const ALERTS_HISTORY_KEY = 'hud:alerts:history';
const TIMELINE_EVENTS_KEY = 'hud:timeline:events';

declare global {
  var __hudHistoryMemory:
    | {
        uptime: Map<string, HistoryPoint[]>;
        uptimeMeta: Map<string, { at: number; label: string; value: number }>;
        vercel: HistoryPoint[];
        vercelMeta: { at: number; label: string; value: number } | null;
        alerts: Map<string, HudAlert>;
        alertHistory: HudAlert[];
        timeline: TimelineItem[];
      }
    | undefined;
}

function memory() {
  if (!globalThis.__hudHistoryMemory) {
    globalThis.__hudHistoryMemory = {
      uptime: new Map(),
      uptimeMeta: new Map(),
      vercel: [],
      vercelMeta: null,
      alerts: new Map(),
      alertHistory: [],
      timeline: [],
    };
  }
  return globalThis.__hudHistoryMemory;
}

function pushLimited(list: HistoryPoint[], point: HistoryPoint): HistoryPoint[] {
  return [...list, point].slice(-STORE_LIST_CAP);
}

function shouldWrite(
  last: { at: number; label: string; value: number } | null | undefined,
  next: { label: string; value: number },
  nowMs: number,
): boolean {
  if (!last) return true;
  if (last.label !== next.label) return true;
  if (Math.abs(last.value - next.value) >= Math.max(25, next.value * 0.15)) return true;
  return nowMs - last.at >= HISTORY_WRITE_MIN_MS;
}

/**
 * Record an uptime latency sample only when status/latency meaningfully changes
 * or at most once every few minutes — avoids burning free-tier commands on polls.
 */
export async function recordUptimeSample(
  url: string,
  latencyMs: number | null,
  statusCode: number | null,
) {
  const nowMs = Date.now();
  const point: HistoryPoint = {
    at: new Date(nowMs).toISOString(),
    value: latencyMs ?? (statusCode && statusCode >= 500 ? 8000 : 0),
    label: statusCode != null ? String(statusCode) : 'down',
  };

  const redis = getHudRedis();
  const metaKey = `${UPTIME_META_PREFIX}${encodeURIComponent(url)}`;

  if (redis) {
    const last = await redis.get<{ at: number; label: string; value: number }>(metaKey);
    if (!shouldWrite(last, { label: point.label ?? '', value: point.value }, nowMs)) return;
    // 2 commands: list push+trim+expire pipelined, meta set
    const key = `${UPTIME_KEY_PREFIX}${encodeURIComponent(url)}`;
    const pipe = redis.pipeline();
    pipe.lpush(key, JSON.stringify(point));
    pipe.ltrim(key, 0, STORE_LIST_CAP - 1);
    pipe.expire(key, STORE_TTL_SECONDS);
    pipe.set(metaKey, { at: nowMs, label: point.label ?? '', value: point.value }, {
      ex: STORE_TTL_SECONDS,
    });
    await pipe.exec();
    return;
  }

  const store = memory();
  const last = store.uptimeMeta.get(url);
  if (!shouldWrite(last, { label: point.label ?? '', value: point.value }, nowMs)) return;
  store.uptime.set(url, pushLimited(store.uptime.get(url) ?? [], point));
  store.uptimeMeta.set(url, { at: nowMs, label: point.label ?? '', value: point.value });
}

export async function recordVercelHealthSample(score: number, label: string) {
  const nowMs = Date.now();
  const point: HistoryPoint = {
    at: new Date(nowMs).toISOString(),
    value: score,
    label,
  };

  const redis = getHudRedis();
  if (redis) {
    const last = await redis.get<{ at: number; label: string; value: number }>(VERCEL_META_KEY);
    if (!shouldWrite(last, { label, value: score }, nowMs)) return;
    const pipe = redis.pipeline();
    pipe.lpush(VERCEL_KEY, JSON.stringify(point));
    pipe.ltrim(VERCEL_KEY, 0, STORE_LIST_CAP - 1);
    pipe.expire(VERCEL_KEY, STORE_TTL_SECONDS);
    pipe.set(VERCEL_META_KEY, { at: nowMs, label, value: score }, { ex: STORE_TTL_SECONDS });
    await pipe.exec();
    return;
  }

  const store = memory();
  if (!shouldWrite(store.vercelMeta, { label, value: score }, nowMs)) return;
  store.vercel = pushLimited(store.vercel, point);
  store.vercelMeta = { at: nowMs, label, value: score };
}

async function readList(key: string): Promise<HistoryPoint[]> {
  const points = await readCappedList<HistoryPoint>(key);
  return points.reverse();
}

export async function getHistorySnapshot(uptimeUrls: string[] = []): Promise<HistoryResponse> {
  const redis = getHudRedis();
  const uptime: Record<string, HistoryPoint[]> = {};

  if (redis) {
    await Promise.all(
      uptimeUrls.map(async (url) => {
        uptime[url] = await readList(`${UPTIME_KEY_PREFIX}${encodeURIComponent(url)}`);
      }),
    );
    return {
      uptime,
      vercel: await readList(VERCEL_KEY),
      syncedAt: new Date().toISOString(),
      storage: 'upstash',
    };
  }

  const store = memory();
  for (const url of uptimeUrls) {
    uptime[url] = store.uptime.get(url) ?? [];
  }
  return {
    uptime,
    vercel: store.vercel,
    syncedAt: new Date().toISOString(),
    storage: 'ephemeral',
  };
}

export async function loadAlertState(): Promise<Map<string, HudAlert>> {
  const redis = getHudRedis();
  if (redis) {
    const raw = await redis.get<Record<string, HudAlert>>(ALERTS_STATE_KEY);
    return new Map(Object.entries(raw ?? {}));
  }
  return new Map(memory().alerts);
}

export async function saveAlertState(alerts: Map<string, HudAlert>): Promise<StorageMode> {
  const redis = getHudRedis();
  const obj = Object.fromEntries(alerts.entries());
  if (redis) {
    await redis.set(ALERTS_STATE_KEY, obj, { ex: STORE_TTL_SECONDS });
    return 'upstash';
  }
  memory().alerts = new Map(alerts);
  return 'ephemeral';
}

/** Append alert lifecycle events (activations / recoveries) for drawer history. */
export async function appendAlertHistory(entries: HudAlert[]): Promise<void> {
  if (entries.length === 0) return;
  const redis = getHudRedis();
  if (redis) {
    // One GET + one SET of capped JSON array (2 cmds) instead of N×LPUSH
    const existing = (await redis.get<HudAlert[]>(ALERTS_HISTORY_KEY)) ?? [];
    const merged = [...entries, ...(Array.isArray(existing) ? existing : [])].slice(
      0,
      STORE_LIST_CAP,
    );
    await redis.set(ALERTS_HISTORY_KEY, merged, { ex: STORE_TTL_SECONDS });
    return;
  }
  const store = memory();
  store.alertHistory = [...entries, ...store.alertHistory].slice(0, STORE_LIST_CAP);
}

export async function listAlertHistory(limit = 60): Promise<HudAlert[]> {
  const capped = Math.max(1, Math.min(limit, STORE_LIST_CAP));
  const redis = getHudRedis();
  if (redis) {
    const existing = (await redis.get<HudAlert[]>(ALERTS_HISTORY_KEY)) ?? [];
    return (Array.isArray(existing) ? existing : []).slice(0, capped);
  }
  return memory().alertHistory.slice(0, capped);
}

/**
 * Persist merged timeline as a single JSON value (1 GET + 1 SET when changed).
 * Avoids up to ~500 RPUSH commands per rewrite.
 */
export async function persistTimelineEvents(items: TimelineItem[]): Promise<void> {
  if (items.length === 0) return;
  const redis = getHudRedis();
  const nowMs = Date.now();

  if (redis) {
    const existing = (await redis.get<TimelineItem[]>(TIMELINE_EVENTS_KEY)) ?? [];
    const prev = Array.isArray(existing) ? existing : [];
    const byId = new Map<string, TimelineItem>();
    for (const item of [...items, ...prev]) {
      const cur = byId.get(item.id);
      if (!cur || Date.parse(item.at) >= Date.parse(cur.at)) byId.set(item.id, item);
    }
    const merged = [...byId.values()]
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, STORE_LIST_CAP);

    // Skip write when ids+order unchanged (cheap fingerprint)
    const prevSig = prev
      .slice(0, 40)
      .map((i) => `${i.id}:${i.at}`)
      .join('|');
    const nextSig = merged
      .slice(0, 40)
      .map((i) => `${i.id}:${i.at}`)
      .join('|');
    if (prevSig === nextSig && prev.length === merged.length) return;

    // Throttle identical-size rewrites to at most every few minutes unless new ids appear
    const known = new Set(prev.map((i) => i.id));
    const hasFresh = merged.some((i) => !known.has(i.id));
    if (!hasFresh && prev.length > 0) {
      const meta = await redis.get<{ at: number }>(`${TIMELINE_EVENTS_KEY}:meta`);
      if (meta && nowMs - meta.at < HISTORY_WRITE_MIN_MS) return;
    }

    const pipe = redis.pipeline();
    pipe.set(TIMELINE_EVENTS_KEY, merged, { ex: STORE_TTL_SECONDS });
    pipe.set(`${TIMELINE_EVENTS_KEY}:meta`, { at: nowMs }, { ex: STORE_TTL_SECONDS });
    await pipe.exec();
    return;
  }

  const store = memory();
  const byId = new Map<string, TimelineItem>();
  for (const item of [...items, ...store.timeline]) {
    const prev = byId.get(item.id);
    if (!prev || Date.parse(item.at) >= Date.parse(prev.at)) byId.set(item.id, item);
  }
  store.timeline = [...byId.values()]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, STORE_LIST_CAP);
}

export async function loadPersistedTimeline(limit = 200): Promise<TimelineItem[]> {
  const capped = Math.max(1, Math.min(limit, STORE_LIST_CAP));
  const redis = getHudRedis();
  if (redis) {
    const existing = (await redis.get<TimelineItem[]>(TIMELINE_EVENTS_KEY)) ?? [];
    return (Array.isArray(existing) ? existing : []).slice(0, capped);
  }
  return memory().timeline.slice(0, capped);
}

export function storageMode(): StorageMode {
  return getHudStorageMode();
}
