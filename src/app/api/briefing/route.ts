import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import { buildBriefing } from '@/lib/hud/briefing';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const data = await buildBriefing();
  return NextResponse.json(data);
}
