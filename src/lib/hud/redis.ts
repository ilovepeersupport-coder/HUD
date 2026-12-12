import 'server-only';
import { Redis } from '@upstash/redis';

/**
 * Durable HUD store via Vercel Marketplace Upstash Redis ("hud-redis").
 * Prefers KV_REST_API_URL / KV_REST_API_TOKEN (Marketplace), falls back to
 * UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, then Redis.fromEnv().
 * Never import this from client components — secrets stay server-side.
 */

export type StorageMode = 'upstash' | 'ephemeral';

/** List caps stay well within free-tier command budgets. */
export const STORE_LIST_CAP = 500;
/** ~30 days TTL on durable lists / hashes. */
export const STORE_TTL_SECONDS = 60 * 60 * 24 * 30;
/** Min interval between identical history samples (avoid per-poll writes). */
export const HISTORY_WRITE_MIN_MS = 3 * 60 * 1000;

let redisClient: Redis | null | undefined;

function readRestCredentials(): { url: string; token: string } | null {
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

export function getHudRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;

  const creds = readRestCredentials();
  if (creds) {
    redisClient = new Redis({ url: creds.url, token: creds.token });
    return redisClient;
  }

  // Last resort: Redis.fromEnv() (UPSTASH_REDIS_REST_* only)
  if (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()) {
    try {
      redisClient = Redis.fromEnv();
      return redisClient;
    } catch {
      // fall through to memory
    }
  }

  redisClient = null;
  return null;
}

export function getHudStorageMode(): StorageMode {
  return getHudRedis() ? 'upstash' : 'ephemeral';
}

export function storageLabel(mode: StorageMode = getHudStorageMode()): 'REDIS' | 'MEMORY' {
  return mode === 'upstash' ? 'REDIS' : 'MEMORY';
}

/** Push JSON onto a capped Redis list (newest first) with TTL. */
export async function pushCappedList(
  key: string,
  value: unknown,
  cap = STORE_LIST_CAP,
  ttlSeconds = STORE_TTL_SECONDS,
): Promise<void> {
  const redis = getHudRedis();
  if (!redis) return;
  const payload = typeof value === 'string' ? value : JSON.stringify(value);
  await redis.lpush(key, payload);
  await redis.ltrim(key, 0, cap - 1);
  await redis.expire(key, ttlSeconds);
}

export async function readCappedList<T>(key: string, cap = STORE_LIST_CAP): Promise<T[]> {
  const redis = getHudRedis();
  if (!redis) return [];
  const raw = await redis.lrange(key, 0, cap - 1);
  return (raw ?? [])
    .map((item) => {
      try {
        return (typeof item === 'string' ? JSON.parse(item) : item) as T;
      } catch {
        return null;
      }
    })
    .filter((item): item is T => item != null);
}
