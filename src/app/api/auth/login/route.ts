import { NextResponse } from 'next/server';
import { verifyHudPassword } from '@/lib/auth/password';
import { createSessionToken, getSessionCookieConfig } from '@/lib/auth/session';
import { ALLOWED_GITHUB_USERNAME, OPERATOR_DISPLAY_NAME } from '@/lib/auth/types';

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === 'string' ? body.password : '';

    const result = await verifyHudPassword(password);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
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
    const message = error instanceof Error ? error.message : 'Authentication service error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
