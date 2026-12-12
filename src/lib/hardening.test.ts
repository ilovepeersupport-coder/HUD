import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import {
  __resetLoginRateLimitMemoryForTests,
  checkLoginRateLimit,
  recordLoginFailure,
} from '@/lib/auth/login-rate-limit';
import { verifyJarvisWebhookBearer } from '@/lib/jarvis/store';
import { matchLocalJarvisCommand } from '@/lib/jarvis/local-commands';
import { parseBotAddress } from '@/lib/bots';
import { playSfx, unlockSfx } from '@/lib/sfx';

beforeEach(() => {
  process.env.AUTH_SECRET = 'test-auth-secret-32chars-minimum!!';
  process.env.JARVIS_WEBHOOK_SECRET = 'jarvis-test-secret';
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  __resetLoginRateLimitMemoryForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
  __resetLoginRateLimitMemoryForTests();
});

describe('auth middleware', () => {
  it('redirects page requests to /login when not logged in', async () => {
    const request = new NextRequest('http://localhost/dashboard');
    const response = await middleware(request);
    expect(response.status).toBeGreaterThanOrEqual(300);
    expect(response.status).toBeLessThan(400);
    expect(response.headers.get('location')).toContain('/login');
  });

  it('returns 401 for API requests when not logged in', async () => {
    const request = new NextRequest('http://localhost/api/github/repos');
    const response = await middleware(request);
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.code).toBe('AUTH_REQUIRED');
  });
});

describe('jarvis callback bearer', () => {
  it('rejects missing or wrong bearer tokens', async () => {
    expect(await verifyJarvisWebhookBearer(null)).toBe(false);
    expect(await verifyJarvisWebhookBearer('Bearer')).toBe(false);
    expect(await verifyJarvisWebhookBearer('Bearer wrong-secret')).toBe(false);
  });

  it('accepts the configured webhook secret', async () => {
    expect(await verifyJarvisWebhookBearer('Bearer jarvis-test-secret')).toBe(true);
  });
});

describe('login rate limiter', () => {
  function req(ip: string) {
    return new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
    });
  }

  it('allows the first failures then blocks with retry-after', async () => {
    const ip = '203.0.113.10';
    for (let i = 0; i < 5; i += 1) {
      const state = await checkLoginRateLimit(req(ip));
      expect(state.ok).toBe(true);
      await recordLoginFailure(req(ip));
    }
    const blocked = await checkLoginRateLimit(req(ip));
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe('local intent matching', () => {
  it('matches common HUD intents', () => {
    expect(matchLocalJarvisCommand('show me the map')?.action.type).toBe('show_map3d');
    expect(matchLocalJarvisCommand('brief me')?.action.type).toBe('brief_me');
    expect(matchLocalJarvisCommand('refresh telemetry')?.action.type).toBe('sync');
  });
});

describe('bot alias matching', () => {
  it('parses alias-addressed crew commands', () => {
    const hit = parseBotAddress('ask gmail bot to summarize inbox');
    expect(hit?.bot.name).toBe('Gmail Bot');
    expect(hit?.botMessage).toMatch(/summarize inbox/i);
  });
});

describe('sfx module', () => {
  it('does not throw without AudioContext', () => {
    const original = globalThis.window;
    // @ts-expect-error intentional SSR-like environment
    delete globalThis.window;
    expect(() => unlockSfx()).not.toThrow();
    expect(() => playSfx('click')).not.toThrow();
    expect(() => playSfx('error')).not.toThrow();
    globalThis.window = original;
  });
});
