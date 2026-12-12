import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { getCloudflareStatus } from '@/lib/deployments/cloudflare';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === '1';

  const data = await getCloudflareStatus(force);
  return NextResponse.json(data);
}
