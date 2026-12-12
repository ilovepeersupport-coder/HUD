import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { buildTimeline } from '@/lib/hud/timeline';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const data = await buildTimeline();
  return NextResponse.json(data);
}
