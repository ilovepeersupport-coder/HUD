import type { CiState } from './github/types';

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return 'N/A';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo ago`;
  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears}y ago`;
}

export function formatSyncClock(iso: string | null | undefined): string {
  if (!iso) return '--:--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface CiVisualMeta {
  label: string;
  shortLabel: string;
  hex: string;
  emissiveHex: string;
  dotClass: string;
  badgeClass: string;
  textClass: string;
}

export function getCiMeta(state: CiState): CiVisualMeta {
  switch (state) {
    case 'success':
      return {
        label: 'CI PASSING',
        shortLabel: 'PASS',
        hex: '#10b981',
        emissiveHex: '#34d399',
        dotClass: 'bg-emerald-400 shadow-[0_0_10px_#10b981]',
        badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
        textClass: 'text-emerald-300 hud-glow-emerald',
      };
    case 'pending':
      return {
        label: 'CI RUNNING',
        shortLabel: 'RUN',
        hex: '#f59e0b',
        emissiveHex: '#fbbf24',
        dotClass: 'bg-amber-400 shadow-[0_0_10px_#f59e0b]',
        badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
        textClass: 'text-amber-300 hud-glow-amber',
      };
    case 'failure':
      return {
        label: 'CI FAILING',
        shortLabel: 'FAIL',
        hex: '#ef4444',
        emissiveHex: '#f87171',
        dotClass: 'bg-red-500 shadow-[0_0_10px_#ef4444]',
        badgeClass: 'border-red-500/55 bg-red-500/15 text-red-300',
        textClass: 'text-red-300 hud-glow-crimson',
      };
    default:
      return {
        label: 'NO CI RUNS',
        shortLabel: 'IDLE',
        hex: '#00e5ff',
        emissiveHex: '#38bdf8',
        dotClass: 'bg-cyan-400 shadow-[0_0_8px_#00e5ff]',
        badgeClass: 'border-cyan-400/40 bg-cyan-500/10 text-cyan-300',
        textClass: 'text-cyan-300 hud-glow-cyan',
      };
  }
}
