import { NextResponse } from 'next/server';
import {
  updateJarvisCommandStatus,
  verifyJarvisWebhookBearer,
} from '@/lib/jarvis/store';
import type { JarvisCallbackStatus } from '@/lib/jarvis/types';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<JarvisCallbackStatus>([
  'received',
  'answered',
  'handed_off',
  'error',
]);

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
      }
    | null;

  const commandId = typeof body?.commandId === 'string' ? body.commandId.trim() : '';
  const statusRaw = typeof body?.status === 'string' ? body.status.trim() : '';
  const message =
    typeof body?.message === 'string'
      ? body.message
      : body?.message === null || body?.message === undefined
        ? null
        : null;

  if (!commandId) {
    return NextResponse.json({ error: 'commandId is required.' }, { status: 400 });
  }

  if (!VALID_STATUSES.has(statusRaw as JarvisCallbackStatus)) {
    return NextResponse.json(
      { error: 'status must be one of: received, answered, handed_off, error.' },
      { status: 400 },
    );
  }

  const updated = await updateJarvisCommandStatus({
    commandId,
    status: statusRaw as JarvisCallbackStatus,
    message,
  });

  if (!updated) {
    return NextResponse.json({ error: 'Command not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, command: updated });
}
