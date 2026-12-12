import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/server';
import {
  createJarvisCommand,
  forwardJarvisWebhook,
  getJarvisStorageMode,
  isJarvisWebhookConfigured,
  updateJarvisCommandStatus,
} from '@/lib/jarvis/store';
import type { JarvisCommandSubmitResponse } from '@/lib/jarvis/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { command?: unknown; source?: unknown; local?: unknown; message?: unknown; status?: unknown }
    | null;

  const command = typeof body?.command === 'string' ? body.command.trim() : '';
  const source =
    body?.source === 'voice' ? 'voice' : body?.source === 'local' ? 'local' : 'text';

  if (!command) {
    return NextResponse.json({ error: 'Command text is required.' }, { status: 400 });
  }

  if (command.length > 500) {
    return NextResponse.json({ error: 'Command exceeds 500 character limit.' }, { status: 400 });
  }

  // Persist client-executed local commands into the shared store (no webhook forward)
  if (body?.local === true) {
    const localMessage =
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim()
        : 'Executed locally by HUD.';
    const localStatus = body.status === 'error' ? 'error' : 'local';
    const record = await createJarvisCommand({
      command,
      source: 'local',
      local: true,
      status: localStatus,
      message: localMessage,
    });
    const payload: JarvisCommandSubmitResponse = {
      ok: localStatus !== 'error',
      command: record,
      storage: getJarvisStorageMode(),
      webhookConfigured: isJarvisWebhookConfigured(),
      webhookForwarded: false,
    };
    return NextResponse.json(payload);
  }

  if (source === 'local') {
    return NextResponse.json(
      { error: 'Local source requires local:true persistence payload.' },
      { status: 400 },
    );
  }

  const webhookConfigured = isJarvisWebhookConfigured();
  if (!webhookConfigured) {
    const record = await createJarvisCommand({
      command,
      source,
      status: 'error',
      message: 'WEBHOOK NOT CONFIGURED // set JARVIS_WEBHOOK_URL and JARVIS_WEBHOOK_SECRET',
    });

    const payload: JarvisCommandSubmitResponse = {
      ok: false,
      command: record,
      storage: getJarvisStorageMode(),
      webhookConfigured: false,
      webhookForwarded: false,
      error: 'WEBHOOK NOT CONFIGURED',
    };
    return NextResponse.json(payload, { status: 503 });
  }

  const record = await createJarvisCommand({
    command,
    source,
    status: 'sent',
    message: null,
  });

  const forward = await forwardJarvisWebhook({
    commandId: record.commandId,
    command: record.command,
    source,
    timestamp: record.createdAt,
    origin: 'hud',
  });

  if (!forward.ok) {
    const failed = await updateJarvisCommandStatus({
      commandId: record.commandId,
      status: 'error',
      message: forward.error,
    });

    const payload: JarvisCommandSubmitResponse = {
      ok: false,
      command: failed ?? record,
      storage: getJarvisStorageMode(),
      webhookConfigured: true,
      webhookForwarded: false,
      error: forward.error,
    };
    return NextResponse.json(payload, { status: 502 });
  }

  const payload: JarvisCommandSubmitResponse = {
    ok: true,
    command: record,
    storage: getJarvisStorageMode(),
    webhookConfigured: true,
    webhookForwarded: true,
  };
  return NextResponse.json(payload);
}
