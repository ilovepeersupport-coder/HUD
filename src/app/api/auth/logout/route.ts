import { NextResponse } from 'next/server';
import { getSessionCookieConfig } from '@/lib/auth/session';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  const cookieConfig = getSessionCookieConfig(0);
  response.cookies.set(cookieConfig.name, '', cookieConfig);
  return response;
}
