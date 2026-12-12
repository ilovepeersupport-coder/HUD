import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import {
  getJarvisStorageMode,
  isJarvisWebhookConfigured,
  listJarvisCommands,
} from '@/lib/jarvis/store';
import type { JarvisCommandsResponse } from '@/lib/jarvis/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const commands = await listJarvisCommands(25);
  const payload: JarvisCommandsResponse = {
    commands,
    storage: getJarvisStorageMode(),
    webhookConfigured: isJarvisWebhookConfigured(),
    syncedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload);
}
