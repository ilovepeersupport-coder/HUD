import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { getGitHubOAuthConfig } from '@/lib/auth/github-oauth';

export async function GET() {
  const session = await getServerSession();
  const githubOAuth = getGitHubOAuthConfig();

  if (!session) {
    return NextResponse.json({
      authenticated: false,
      githubOAuthEnabled: githubOAuth.enabled,
      allowedUsername: githubOAuth.allowedUsername,
    });
  }

  return NextResponse.json({
    authenticated: true,
    operator: {
      username: session.username,
      displayName: session.displayName,
      provider: session.provider,
    },
    githubOAuthEnabled: githubOAuth.enabled,
  });
}
