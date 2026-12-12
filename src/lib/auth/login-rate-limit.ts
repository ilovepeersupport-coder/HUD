import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { getHudRedis } from '@/lib/hud/redis';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const FAILURE_DELAY_MS = 280;

declare global {
  var __hudLoginFailMemory: Map<string, number[]> | undefined;
}

function memoryBuckets(): Map<string, number[]> {
  if (!globalThis.__hudLoginFailMemory) {
    globalThis.__hudLoginFailMemory = new Map();
  }
  return globalThis.__hudLoginFailMemory;
}

export function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

function prune(timestamps: number[], now: number): number[] {
  return timestamps.filter((t) => now - t < WINDOW_MS);
}

let redisLimiter: Ratelimit | null | undefined;

function getRedisLimiter(): Ratelimit | null {
  if (redisLimiter !== undefined) return redisLimiter;
  const redis = getHudRedis();
  if (!redis) {
    redisLimiter = null;
    return null;
  }
  redisLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(MAX_FAILURES, '15 m'),
    prefix: 'hud:login:fail',
    analytics: false,
  });
  return redisLimiter;
}

export async function checkLoginRateLimit(request: Request): Promise<{
  ok: boolean;
  retryAfterSeconds: number;
  remaining: number;
}> {
  const ip = clientIpFromRequest(request);
  const limiter = getRedisLimiter();

  if (limiter) {
    const state = await limiter.getRemaining(ip);
    const blocked = state.remaining <= 0;
    const retryAfterSeconds = blocked
      ? Math.max(1, Math.ceil((state.reset - Date.now()) / 1000))
      : 0;
    return {
      ok: !blocked,
      retryAfterSeconds,
      remaining: Math.max(0, state.remaining),
    };
  }

  const now = Date.now();
  const buckets = memoryBuckets();
  const next = prune(buckets.get(ip) ?? [], now);
  buckets.set(ip, next);
  if (next.length >= MAX_FAILURES) {
    const oldest = next[0] ?? now;
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000)),
    };
  }
  return {
    ok: true,
    remaining: Math.max(0, MAX_FAILURES - next.length),
    retryAfterSeconds: 0,
  };
}

/** Record a failed login against the IP budget (5 / 15m). */
export async function recordLoginFailure(request: Request): Promise<void> {
  const ip = clientIpFromRequest(request);
  const limiter = getRedisLimiter();
  if (limiter) {
    await limiter.limit(ip);
    return;
  }
  const now = Date.now();
  const buckets = memoryBuckets();
  const next = prune(buckets.get(ip) ?? [], now);
  next.push(now);
  buckets.set(ip, next);
}

export async function failureDelay(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS));
}

export const LOGIN_GENERIC_DENIED = 'ACCESS DENIED';
export const LOGIN_RATE_LIMITED = 'TOO MANY ATTEMPTS // TRY AGAIN LATER';

/** Test helper — reset in-memory buckets between tests. */
export function __resetLoginRateLimitMemoryForTests(): void {
  globalThis.__hudLoginFailMemory = new Map();
  redisLimiter = undefined;
}
