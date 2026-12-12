import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth/server';
import { GitHubApiError, listRepositories } from '@/lib/github/client';
import type { ReposApiResponse } from '@/lib/github/types';
import { HudShell } from '@/components/hud/HudShell';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  let initialReposData: ReposApiResponse | null = null;
  let initialError: string | null = null;

  try {
    initialReposData = await listRepositories(false);
  } catch (error) {
    if (error instanceof GitHubApiError) {
      initialError = error.isRateLimited
        ? 'GitHub API rate limit reached on initial boot. Click Retry Uplink or add GITHUB_TOKEN for 5,000 req/hr.'
        : error.message;
    } else {
      initialError = 'Unable to load initial GitHub telemetry.';
    }
  }

  return (
    <HudShell
      operatorName={session.displayName}
      operatorUsername={session.username}
      initialReposData={initialReposData}
      initialError={initialError}
    />
  );
}
