import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { getUptimeStatus } from '@/lib/deployments/uptime';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === '1';

  const data = await getUptimeStatus(force);
  return NextResponse.json(data);
}
