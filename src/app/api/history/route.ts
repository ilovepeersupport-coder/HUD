import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { getUptimeStatus } from '@/lib/deployments/uptime';
import { getHistorySnapshot } from '@/lib/hud/history';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const uptime = await getUptimeStatus(false);
  const data = await getHistorySnapshot(uptime.probes.map((p) => p.url));
  return NextResponse.json(data);
}
