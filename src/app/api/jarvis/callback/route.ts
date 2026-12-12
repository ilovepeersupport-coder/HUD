import { NextResponse } from 'next/server';
import { getBotByName } from '@/lib/bots';
import {
  updateJarvisCommandStatus,
  verifyJarvisWebhookBearer,
} from '@/lib/jarvis/store';
import type { JarvisCallbackStatus, JarvisMissionStatus } from '@/lib/jarvis/types';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<JarvisCallbackStatus>([
  'received',
  'answered',
  'handed_off',
  'error',
]);

const VALID_MISSION = new Set<JarvisMissionStatus>(['queued', 'working', 'done', 'failed']);

export async function POST(request: Request) {
  const authorized = await verifyJarvisWebhookBearer(request.headers.get('authorization'));
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        commandId?: unknown;
        status?: unknown;
        message?: unknown;
        missionTitle?: unknown;
        missionStatus?: unknown;
        link?: unknown;
        progress?: unknown;
        bot?: unknown;
      }
    | null;

  const commandId = typeof body?.commandId === 'string' ? body.commandId.trim() : '';
  const statusRaw = typeof body?.status === 'string' ? body.status.trim() : '';
  const message = typeof body?.message === 'string' ? body.message : null;
  const missionTitle = typeof body?.missionTitle === 'string' ? body.missionTitle : undefined;
  const missionStatusRaw =
    typeof body?.missionStatus === 'string' ? body.missionStatus.trim() : null;
  const link = typeof body?.link === 'string' ? body.link : body?.link === null ? null : undefined;
  const progress = typeof body?.progress === 'number' ? body.progress : undefined;
  const botRaw = typeof body?.bot === 'string' ? body.bot.trim() : null;
  const bot = botRaw ? getBotByName(botRaw)?.name ?? botRaw : undefined;

  if (!commandId) {
    return NextResponse.json({ error: 'commandId is required.' }, { status: 400 });
  }

  if (!VALID_STATUSES.has(statusRaw as JarvisCallbackStatus)) {
    return NextResponse.json(
      { error: 'status must be one of: received, answered, handed_off, error.' },
      { status: 400 },
    );
  }

  if (missionStatusRaw && !VALID_MISSION.has(missionStatusRaw as JarvisMissionStatus)) {
    return NextResponse.json(
      { error: 'missionStatus must be one of: queued, working, done, failed.' },
      { status: 400 },
    );
  }

  const updated = await updateJarvisCommandStatus({
    commandId,
    status: statusRaw as JarvisCallbackStatus,
    message,
    missionTitle,
    missionStatus: missionStatusRaw as JarvisMissionStatus | null,
    link,
    progress,
    bot,
  });

  if (!updated) {
    return NextResponse.json({ error: 'Command not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, command: updated });
}
