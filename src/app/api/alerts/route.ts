import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { acknowledgeAlert, evaluateAlerts } from '@/lib/hud/alerts';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const force = new URL(request.url).searchParams.get('force') === '1';
  const data = await evaluateAlerts(force);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { alertId?: unknown } | null;
  const alertId = typeof body?.alertId === 'string' ? body.alertId : '';
  if (!alertId) return NextResponse.json({ error: 'alertId required' }, { status: 400 });
  const data = await acknowledgeAlert(alertId);
  return NextResponse.json(data);
}
