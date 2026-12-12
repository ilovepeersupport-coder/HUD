import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { GitHubApiError } from '@/lib/github/client';
import { getRepoInsights } from '@/lib/hud/insights';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ owner: string; repo: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { owner, repo } = await context.params;
  try {
    const data = await getRepoInsights(owner, repo);
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Failed to load repo insights.' }, { status: 502 });
  }
}
