import 'server-only';
import { Redis } from '@upstash/redis';
import type {
  JarvisCallbackStatus,
  JarvisCommandRecord,
  JarvisCommandSource,
  JarvisCommandStatus,
  JarvisStatusEvent,
} from './types';

const COMMAND_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const INDEX_KEY = 'hud:jarvis:commands';
const MAX_COMMANDS = 40;

type StorageMode = 'upstash' | 'ephemeral';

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

function getUpstashEnv(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL?.trim() ||
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    '';
  const token =
    process.env.KV_REST_API_TOKEN?.trim() ||
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    '';
  if (!url || !token) return null;
  return { url, token };
}

let redisClient: Redis | null | undefined;

function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;
  const env = getUpstashEnv();
  if (!env) {
    redisClient = null;
    return null;
  }
  redisClient = new Redis({ url: env.url, token: env.token });
  return redisClient;
}

export function getJarvisStorageMode(): StorageMode {
  return getRedis() ? 'upstash' : 'ephemeral';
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
    await redis.set(commandKey(record.commandId), record, { ex: COMMAND_TTL_SECONDS });
    // Keep newest-first index
    await redis.lrem(INDEX_KEY, 0, record.commandId);
    await redis.lpush(INDEX_KEY, record.commandId);
    await redis.ltrim(INDEX_KEY, 0, MAX_COMMANDS - 1);
    await redis.expire(INDEX_KEY, COMMAND_TTL_SECONDS);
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
    const records = await Promise.all(
      ids.map(async (id) => redis.get<JarvisCommandRecord>(commandKey(String(id)))),
    );
    return records.filter((item): item is JarvisCommandRecord => Boolean(item));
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
}): Promise<JarvisCommandRecord | null> {
  const existing = await getJarvisCommand(params.commandId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextMessage =
    typeof params.message === 'string' && params.message.trim().length > 0
      ? params.message.trim()
      : existing.message;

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
  };

  await saveCommand(updated);
  return updated;
}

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
