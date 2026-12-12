import { NextResponse } from 'next/server';
import { listBots } from '@/lib/bots';
import { getServerSession } from '@/lib/auth/server';

export const dynamic = 'force-dynamic';

/** Public crew roster (names/roles/accents only — no secrets). */
export async function GET() {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  return NextResponse.json({
    bots: listBots().map((bot) => ({
      name: bot.name,
      role: bot.role,
      accent: bot.accent,
      icon: bot.icon,
      aliases: bot.aliases,
    })),
    syncedAt: new Date().toISOString(),
  });
}
