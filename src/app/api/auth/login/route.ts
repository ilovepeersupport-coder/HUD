import { NextResponse } from 'next/server';
import {
  checkLoginRateLimit,
  failureDelay,
  LOGIN_GENERIC_DENIED,
  LOGIN_RATE_LIMITED,
  recordLoginFailure,
} from '@/lib/auth/login-rate-limit';
import { verifyHudPassword } from '@/lib/auth/password';
import { createSessionToken, getSessionCookieConfig } from '@/lib/auth/session';
import { ALLOWED_GITHUB_USERNAME, OPERATOR_DISPLAY_NAME } from '@/lib/auth/types';

export async function POST(request: Request) {
  try {
    const limited = await checkLoginRateLimit(request);
    if (!limited.ok) {
      await failureDelay();
      return NextResponse.json(
        { error: LOGIN_RATE_LIMITED },
        {
          status: 429,
          headers: {
            'Retry-After': String(limited.retryAfterSeconds || 60),
          },
        },
      );
    }

    const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === 'string' ? body.password : '';

    const result = await verifyHudPassword(password);
    if (!result.ok) {
      if (result.status === 401 || result.status === 400) {
        await recordLoginFailure(request);
      }
      await failureDelay();
      const status = result.status === 503 ? 503 : 401;
      return NextResponse.json({ error: LOGIN_GENERIC_DENIED }, { status });
    }

    const token = await createSessionToken({
      provider: 'password',
      username: ALLOWED_GITHUB_USERNAME,
      displayName: OPERATOR_DISPLAY_NAME,
    });

    const response = NextResponse.json({
      ok: true,
      operator: {
        username: ALLOWED_GITHUB_USERNAME,
        displayName: OPERATOR_DISPLAY_NAME,
      },
    });

    response.cookies.set(getSessionCookieConfig().name, token, getSessionCookieConfig());
    return response;
  } catch (error) {
    console.error('[hud-auth] login failed', error);
    await failureDelay();
    return NextResponse.json({ error: LOGIN_GENERIC_DENIED }, { status: 500 });
  }
}
