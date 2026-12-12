import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { getRepositoryFile, GitHubApiError } from '@/lib/github/client';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ owner: string; repo: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { owner, repo } = await context.params;
  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') ?? '';
  const ref = searchParams.get('ref') ?? undefined;

  try {
    const data = await getRepositoryFile(owner, repo, path, ref);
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
      { error: 'Failed to fetch file content from GitHub.' },
      { status: 502 },
    );
  }
}
