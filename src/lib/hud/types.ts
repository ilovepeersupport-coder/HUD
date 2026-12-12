export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertSource = 'ci' | 'vercel' | 'cloudflare' | 'uptime';

export interface HudAlert {
  id: string;
  source: AlertSource;
  severity: AlertSeverity;
  title: string;
  detail: string;
  spoken: string;
  entityKey: string;
  createdAt: string;
  recoveredAt: string | null;
  acknowledged: boolean;
  active: boolean;
}

export interface AlertsResponse {
  alerts: HudAlert[];
  activeCount: number;
  syncedAt: string;
  storage: 'upstash' | 'ephemeral';
}

export interface BriefingSection {
  title: string;
  lines: string[];
}

export interface BriefingResponse {
  greeting: string;
  spoken: string;
  generatedAt: string;
  sections: BriefingSection[];
}

export type TimelineItemType =
  | 'commit'
  | 'pr'
  | 'issue'
  | 'deploy'
  | 'uptime'
  | 'jarvis'
  | 'alert';

export interface TimelineItem {
  id: string;
  type: TimelineItemType;
  title: string;
  detail: string;
  at: string;
  href?: string | null;
  tone: 'cyan' | 'emerald' | 'amber' | 'red' | 'slate';
  meta?: string;
}

export interface TimelineResponse {
  items: TimelineItem[];
  syncedAt: string;
}

export interface RepoInsightsResponse {
  owner: string;
  repo: string;
  languages: Array<{ name: string; bytes: number; percent: number }>;
  heatmap: Array<{ week: string; days: number[]; total: number }>;
  contributors: Array<{ login: string; contributions: number }>;
  openPrCount: number;
  avgPrAgeHours: number | null;
  oldestPrAgeHours: number | null;
  syncedAt: string;
}

export interface HistoryPoint {
  at: string;
  value: number;
  label?: string;
}

export interface HistoryResponse {
  uptime: Record<string, HistoryPoint[]>;
  vercel: HistoryPoint[];
  syncedAt: string;
  storage: 'upstash' | 'ephemeral';
}
