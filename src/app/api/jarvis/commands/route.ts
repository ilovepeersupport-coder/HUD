import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import {
  getJarvisStorageMode,
  isJarvisWebhookConfigured,
  listJarvisCommands,
  listJarvisMissions,
} from '@/lib/jarvis/store';
import type { JarvisCommandsResponse } from '@/lib/jarvis/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [commands, missions] = await Promise.all([
    listJarvisCommands(25),
    listJarvisMissions(20),
  ]);

  const payload: JarvisCommandsResponse = {
    commands,
    missions,
    storage: getJarvisStorageMode(),
    webhookConfigured: isJarvisWebhookConfigured(),
    syncedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload);
}
