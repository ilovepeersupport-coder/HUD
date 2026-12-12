import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { GitHubApiError, listRepositories } from '@/lib/github/client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === '1';

  try {
    const data = await listRepositories(force);
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return NextResponse.json(
        {
          error: error.message,
          isRateLimited: error.isRateLimited,
          rateLimit: error.rateLimit,
        },
        { status: error.isRateLimited ? 429 : error.status },
      );
    }

    return NextResponse.json(
      { error: 'Failed to contact GitHub API.' },
      { status: 502 },
    );
  }
}
