import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { getCloudflareStatus } from '@/lib/deployments/cloudflare';
import { getUptimeStatus } from '@/lib/deployments/uptime';
import { getVercelStatus } from '@/lib/deployments/vercel';
import type { DeploymentsOverviewResponse } from '@/lib/deployments/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === '1';

  const [vercel, cloudflare, uptime] = await Promise.all([
    getVercelStatus(force),
    getCloudflareStatus(force),
    getUptimeStatus(force),
  ]);

  const payload: DeploymentsOverviewResponse = {
    vercel,
    cloudflare,
    uptime,
    syncedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload);
}
