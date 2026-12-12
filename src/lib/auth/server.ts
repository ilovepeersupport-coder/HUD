import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, type AuthSession } from './types';
import { verifySessionToken } from './session';

export async function getServerSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
