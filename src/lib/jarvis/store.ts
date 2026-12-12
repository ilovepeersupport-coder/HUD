import 'server-only';
import {
  getHudRedis,
  getHudStorageMode,
  STORE_LIST_CAP,
  STORE_TTL_SECONDS,
  type StorageMode,
} from '@/lib/hud/redis';
import type {
  JarvisCallbackStatus,
  JarvisCommandRecord,
  JarvisCommandSource,
  JarvisCommandStatus,
  JarvisMissionStatus,
  JarvisStatusEvent,
} from './types';

const INDEX_KEY = 'hud:jarvis:commands';
const MAX_COMMANDS = STORE_LIST_CAP;

export type { StorageMode };

interface MemoryStore {
  byId: Map<string, JarvisCommandRecord>;
  order: string[];
}

declare global {
  var __hudJarvisMemoryStore: MemoryStore | undefined;
}

function getMemoryStore(): MemoryStore {
  if (!globalThis.__hudJarvisMemoryStore) {
    globalThis.__hudJarvisMemoryStore = {
      byId: new Map(),
      order: [],
    };
  }
  return globalThis.__hudJarvisMemoryStore;
}

function commandKey(commandId: string): string {
  return `hud:jarvis:command:${commandId}`;
}

function getRedis() {
  return getHudRedis();
}

export function getJarvisStorageMode(): StorageMode {
  return getHudStorageMode();
}

export function isJarvisWebhookConfigured(): boolean {
  return Boolean(
    process.env.JARVIS_WEBHOOK_URL?.trim() && process.env.JARVIS_WEBHOOK_SECRET?.trim(),
  );
}

function trimIndex(order: string[]): string[] {
  if (order.length <= MAX_COMMANDS) return order;
  return order.slice(0, MAX_COMMANDS);
}

async function saveCommand(record: JarvisCommandRecord): Promise<void> {
  const redis = getRedis();
  if (redis) {
    // Pipeline keeps each save to one network round-trip (~5 cmds counted)
    const pipe = redis.pipeline();
    pipe.set(commandKey(record.commandId), record, { ex: STORE_TTL_SECONDS });
    pipe.lrem(INDEX_KEY, 0, record.commandId);
    pipe.lpush(INDEX_KEY, record.commandId);
    pipe.ltrim(INDEX_KEY, 0, MAX_COMMANDS - 1);
    pipe.expire(INDEX_KEY, STORE_TTL_SECONDS);
    await pipe.exec();
    return;
  }

  const memory = getMemoryStore();
  memory.byId.set(record.commandId, record);
  memory.order = [record.commandId, ...memory.order.filter((id) => id !== record.commandId)];
  memory.order = trimIndex(memory.order);
  for (const id of [...memory.byId.keys()]) {
    if (!memory.order.includes(id)) {
      memory.byId.delete(id);
    }
  }
}

export async function createJarvisCommand(params: {
  command: string;
  source: JarvisCommandSource;
  local?: boolean;
  status?: JarvisCommandStatus;
  message?: string | null;
  targetBot?: string | null;
  botMessage?: string | null;
  bot?: string | null;
  missionTitle?: string | null;
  missionStatus?: JarvisMissionStatus | null;
}): Promise<JarvisCommandRecord> {
  const now = new Date().toISOString();
  const status = params.status ?? (params.local ? 'local' : 'sent');
  const message = params.message ?? (params.local ? 'Executed locally by HUD.' : null);
  const timeline: JarvisStatusEvent[] = [
    {
      status,
      message,
      at: now,
    },
  ];

  const targetBot = params.targetBot?.trim() || null;
  const botMessage = params.botMessage?.trim() || null;
  const missionStatus =
    params.missionStatus ??
    (targetBot && !params.local ? ('queued' as JarvisMissionStatus) : null);
  const missionTitle =
    params.missionTitle?.trim() ||
    (targetBot ? `${targetBot}: ${botMessage || params.command.trim()}`.slice(0, 120) : null);

  const record: JarvisCommandRecord = {
    commandId: crypto.randomUUID(),
    command: params.command.trim(),
    source: params.source,
    status,
    message,
    createdAt: now,
    updatedAt: now,
    timeline,
    local: Boolean(params.local),
    targetBot,
    botMessage,
    bot: params.bot?.trim() || targetBot,
    missionTitle,
    missionStatus,
    progress: targetBot && !params.local ? 0 : null,
  };

  await saveCommand(record);
  return record;
}

export async function getJarvisCommand(commandId: string): Promise<JarvisCommandRecord | null> {
  const redis = getRedis();
  if (redis) {
    const record = await redis.get<JarvisCommandRecord>(commandKey(commandId));
    return record ?? null;
  }
  return getMemoryStore().byId.get(commandId) ?? null;
}

export async function listJarvisCommands(limit = 25): Promise<JarvisCommandRecord[]> {
  const capped = Math.max(1, Math.min(limit, MAX_COMMANDS));
  const redis = getRedis();

  if (redis) {
    const ids = await redis.lrange(INDEX_KEY, 0, capped - 1);
    if (!ids || ids.length === 0) return [];
    // Single MGET instead of N GETs — keeps 24/7 TV polling under free-tier budget
    const keys = ids.map((id) => commandKey(String(id)));
    const records = await redis.mget<JarvisCommandRecord[]>(...keys);
    return (records ?? []).filter((item): item is JarvisCommandRecord => Boolean(item));
  }

  const memory = getMemoryStore();
  return memory.order
    .slice(0, capped)
    .map((id) => memory.byId.get(id))
    .filter((item): item is JarvisCommandRecord => Boolean(item));
}

export async function updateJarvisCommandStatus(params: {
  commandId: string;
  status: JarvisCallbackStatus;
  message?: string | null;
  missionTitle?: string | null;
  missionStatus?: JarvisMissionStatus | null;
  link?: string | null;
  progress?: number | null;
  bot?: string | null;
}): Promise<JarvisCommandRecord | null> {
  const existing = await getJarvisCommand(params.commandId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextMessage =
    typeof params.message === 'string' && params.message.trim().length > 0
      ? params.message.trim()
      : existing.message;

  const progress =
    typeof params.progress === 'number' && Number.isFinite(params.progress)
      ? Math.max(0, Math.min(100, Math.round(params.progress)))
      : (existing.progress ?? null);

  // Auto-advance mission status from callback when not explicitly provided
  let missionStatus = params.missionStatus ?? existing.missionStatus ?? null;
  if (params.missionStatus == null) {
    if (params.status === 'received') missionStatus = 'working';
    else if (params.status === 'answered' || params.status === 'handed_off') missionStatus = 'done';
    else if (params.status === 'error') missionStatus = 'failed';
  }

  const autoProgress =
    progress ??
    (missionStatus === 'queued'
      ? 5
      : missionStatus === 'working'
        ? 55
        : missionStatus === 'done'
          ? 100
          : missionStatus === 'failed'
            ? existing.progress ?? 100
            : existing.progress ?? null);

  const updated: JarvisCommandRecord = {
    ...existing,
    status: params.status,
    message: nextMessage,
    updatedAt: now,
    timeline: [
      ...existing.timeline,
      {
        status: params.status,
        message: nextMessage,
        at: now,
      },
    ],
    missionTitle:
      typeof params.missionTitle === 'string'
        ? params.missionTitle.trim()
        : (existing.missionTitle ?? null),
    missionStatus,
    link:
      typeof params.link === 'string'
        ? params.link.trim()
        : params.link === null
          ? null
          : (existing.link ?? null),
    progress: autoProgress,
    bot:
      typeof params.bot === 'string' && params.bot.trim()
        ? params.bot.trim()
        : (existing.bot ?? existing.targetBot ?? null),
  };

  await saveCommand(updated);
  return updated;
}

export async function listJarvisMissions(limit = 20): Promise<JarvisCommandRecord[]> {
  const commands = await listJarvisCommands(MAX_COMMANDS);
  return commands
    .filter((cmd) => Boolean(cmd.missionTitle || cmd.missionStatus || cmd.targetBot || cmd.bot))
    .slice(0, limit);
}

export { getHudRedis } from '@/lib/hud/redis';

const encoder = new TextEncoder();

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(digest);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function verifyJarvisWebhookBearer(
  authorizationHeader: string | null,
): Promise<boolean> {
  const secret = process.env.JARVIS_WEBHOOK_SECRET?.trim();
  if (!secret) return false;
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) return false;

  const provided = authorizationHeader.slice('Bearer '.length).trim();
  if (!provided) return false;

  const [providedHash, expectedHash] = await Promise.all([sha256(provided), sha256(secret)]);
  return constantTimeEqual(providedHash, expectedHash);
}

export async function forwardJarvisWebhook(payload: {
  commandId: string;
  command: string;
  source: 'voice' | 'text';
  timestamp: string;
  origin: 'hud';
  targetBot?: string;
  botMessage?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const url = process.env.JARVIS_WEBHOOK_URL?.trim();
  const secret = process.env.JARVIS_WEBHOOK_SECRET?.trim();
  if (!url || !secret) {
    return { ok: false, error: 'WEBHOOK NOT CONFIGURED' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, error: `Webhook responded with HTTP ${response.status}` };
    }
    return { ok: true };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort ? 'Webhook request timed out' : 'Unable to reach JARVIS webhook',
    };
  } finally {
    clearTimeout(timeout);
  }
}
