export type JarvisCommandSource = 'voice' | 'text' | 'local';

export type JarvisCommandStatus =
  | 'sent'
  | 'received'
  | 'answered'
  | 'handed_off'
  | 'error'
  | 'local';

export type JarvisCallbackStatus = 'received' | 'answered' | 'handed_off' | 'error';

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
}

export interface JarvisCommandsResponse {
  commands: JarvisCommandRecord[];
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
