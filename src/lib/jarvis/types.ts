export type JarvisCommandSource = 'voice' | 'text' | 'local';

export type JarvisCommandStatus =
  | 'sent'
  | 'received'
  | 'answered'
  | 'handed_off'
  | 'error'
  | 'local';

export type JarvisCallbackStatus = 'received' | 'answered' | 'handed_off' | 'error';

export type JarvisMissionStatus = 'queued' | 'working' | 'done' | 'failed';

export interface JarvisStatusEvent {
  status: JarvisCommandStatus;
  message: string | null;
  at: string;
}

export interface JarvisCommandRecord {
  commandId: string;
  command: string;
  source: JarvisCommandSource;
  status: JarvisCommandStatus;
  message: string | null;
  createdAt: string;
  updatedAt: string;
  timeline: JarvisStatusEvent[];
  local: boolean;
  missionTitle?: string | null;
  missionStatus?: JarvisMissionStatus | null;
  link?: string | null;
  progress?: number | null;
  /** Canonical crew bot name (e.g. "X Bot") when the command was routed to a bot */
  targetBot?: string | null;
  /** Message body after stripping the bot address */
  botMessage?: string | null;
  /** Bot that authored the latest callback reply */
  bot?: string | null;
}

export interface JarvisCommandsResponse {
  commands: JarvisCommandRecord[];
  missions: JarvisCommandRecord[];
  storage: 'upstash' | 'ephemeral';
  webhookConfigured: boolean;
  syncedAt: string;
}

export interface JarvisCommandSubmitResponse {
  ok: boolean;
  command: JarvisCommandRecord;
  storage: 'upstash' | 'ephemeral';
  webhookConfigured: boolean;
  webhookForwarded: boolean;
  error?: string;
}
