import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth/types';
import { verifySessionToken } from '@/lib/auth/session';

const PUBLIC_PATHS = new Set([
  '/login',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/session',
  // External JARVIS webhook callback — authenticated via JARVIS_WEBHOOK_SECRET bearer token
  '/api/jarvis/callback',
]);

function isStaticAsset(pathname: string): boolean {
  return (
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    /\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$/i.test(pathname)
  );
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isStaticAsset(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (PUBLIC_PATHS.has(pathname)) {
    if (pathname === '/login' && session) {
      const target = request.nextUrl.searchParams.get('next');
      const safeTarget = target && target.startsWith('/') && !target.startsWith('//') ? target : '/';
      return NextResponse.redirect(new URL(safeTarget, request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Unauthorized', code: 'AUTH_REQUIRED' },
        { status: 401 },
      );
    }

    const loginUrl = new URL('/login', request.url);
    const fullPath = `${pathname}${search}`;
    if (fullPath !== '/') {
      loginUrl.searchParams.set('next', fullPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
