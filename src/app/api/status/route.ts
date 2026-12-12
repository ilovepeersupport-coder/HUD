import { NextResponse } from 'next/server';
import { getHudStorageMode } from '@/lib/hud/redis';

export const dynamic = 'force-dynamic';

type CheckState = 'ok' | 'missing' | 'error';

function envPresent(name: string): boolean {
  const value = process.env[name]?.trim();
  return Boolean(value && value.length > 0);
}

async function probeUrl(url: string | undefined, init?: RequestInit): Promise<CheckState> {
  if (!url) return 'missing';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    return res.ok || res.status === 401 || res.status === 403 ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

/**
 * Authenticated health self-check. Reports connectivity / configuration
 * presence only — never returns secret values.
 */
export async function GET() {
  const storage = getHudStorageMode();

  const githubToken = envPresent('GITHUB_TOKEN') || envPresent('GH_TOKEN');
  const vercel = envPresent('VERCEL_TOKEN');
  const cloudflare =
    envPresent('CLOUDFLARE_API_TOKEN') || envPresent('CF_API_TOKEN');
  const jarvisWebhook =
    envPresent('JARVIS_WEBHOOK_URL') && envPresent('JARVIS_WEBHOOK_SECRET');
  const authSecret = envPresent('AUTH_SECRET');
  const hudPassword = envPresent('HUD_PASSWORD');
  const redisConfigured =
    (envPresent('KV_REST_API_URL') && envPresent('KV_REST_API_TOKEN')) ||
    (envPresent('UPSTASH_REDIS_REST_URL') && envPresent('UPSTASH_REDIS_REST_TOKEN'));

  const githubApi = await probeUrl('https://api.github.com/rate_limit', {
    headers: githubToken
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN || process.env.GH_TOKEN}` }
      : {},
  });

  const vercelApi = vercel
    ? await probeUrl('https://api.vercel.com/v2/user', {
        headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}` },
      })
    : ('missing' as CheckState);

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    runtime: {
      nodeEnv: process.env.NODE_ENV ?? 'unknown',
      vercelEnv: process.env.VERCEL_ENV ?? null,
      region: process.env.VERCEL_REGION ?? null,
    },
    integrations: {
      auth: {
        secret: authSecret ? 'ok' : 'missing',
        passwordGate: hudPassword ? 'ok' : 'missing',
      },
      github: {
        token: githubToken ? 'ok' : 'missing',
        api: githubApi,
      },
      vercel: {
        token: vercel ? 'ok' : 'missing',
        api: vercelApi,
      },
      cloudflare: {
        token: cloudflare ? 'ok' : 'missing',
      },
      redis: {
        configured: redisConfigured ? 'ok' : 'missing',
        mode: storage,
      },
      jarvis: {
        webhook: jarvisWebhook ? 'ok' : 'missing',
      },
    },
  });
}
