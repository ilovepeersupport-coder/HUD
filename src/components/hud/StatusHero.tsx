'use client';

import { useCallback, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Cloud,
  Database,
  GitBranch,
  Triangle,
} from 'lucide-react';
import type { DeployHealthSummary } from './DeploymentsPanel';
import type { CiState, RepoSummary } from '@/lib/github/types';

interface StatusHeroProps {
  deployHealth: DeployHealthSummary;
  alertCount: number;
  storageMode: 'upstash' | 'ephemeral';
  repos: RepoSummary[];
  /** Tall TV numbers — only for kiosk/TV when requested. */
  large?: boolean;
  /** Compact horizontal strip (default) so panels keep vertical space. */
  compact?: boolean;
  onOpenAlerts?: () => void;
  onOpenDeployments?: () => void;
}

function healthNumber(
  health: DeployProviderLike,
): { value: string; tone: 'ok' | 'warn' | 'bad' | 'muted' } {
  switch (health) {
    case 'ok':
    case 'up':
      return { value: 'OK', tone: 'ok' };
    case 'building':
    case 'degraded':
      return { value: health === 'building' ? 'BLD' : 'DEG', tone: 'warn' };
    case 'error':
    case 'down':
      return { value: 'ERR', tone: 'bad' };
    default:
      return { value: '—', tone: 'muted' };
  }
}

type DeployProviderLike =
  | DeployHealthSummary['vercel']
  | DeployHealthSummary['cloudflare']
  | DeployHealthSummary['uptime']
  | string;

const TONE_CLASS = {
  ok: 'text-emerald-300',
  warn: 'text-amber-300',
  bad: 'text-red-300',
  muted: 'text-slate-500',
} as const;

const DOT_CLASS = {
  ok: 'bg-emerald-400 shadow-[0_0_6px_#10b981]',
  warn: 'bg-amber-400 shadow-[0_0_6px_#f59e0b]',
  bad: 'bg-red-500 shadow-[0_0_6px_#ef4444]',
  muted: 'bg-slate-500',
} as const;

function ciRollup(repos: RepoSummary[]): { value: string; tone: 'ok' | 'warn' | 'bad' | 'muted' } {
  if (repos.length === 0) return { value: '—', tone: 'muted' };
  const counts: Record<CiState, number> = {
    success: 0,
    pending: 0,
    failure: 0,
    neutral: 0,
  };
  for (const repo of repos) {
    counts[repo.ciStatus] = (counts[repo.ciStatus] ?? 0) + 1;
  }
  if (counts.failure > 0) return { value: String(counts.failure), tone: 'bad' };
  if (counts.pending > 0) return { value: String(counts.pending), tone: 'warn' };
  if (counts.success > 0) return { value: String(counts.success), tone: 'ok' };
  return { value: '0', tone: 'muted' };
}

export function StatusHero({
  deployHealth,
  alertCount,
  storageMode,
  repos,
  large = false,
  compact = true,
  onOpenAlerts,
  onOpenDeployments,
}: StatusHeroProps) {
  const vercel = useMemo(() => healthNumber(deployHealth.vercel), [deployHealth.vercel]);
  const uptime = useMemo(() => healthNumber(deployHealth.uptime), [deployHealth.uptime]);
  const ci = useMemo(() => ciRollup(repos), [repos]);
  const alerts = useMemo(
    () => ({
      value: String(alertCount),
      tone: (alertCount > 0 ? 'bad' : 'ok') as 'ok' | 'bad',
    }),
    [alertCount],
  );
  const store = useMemo(
    () => ({
      value: storageMode === 'upstash' ? 'RDB' : 'MEM',
      tone: (storageMode === 'upstash' ? 'ok' : 'warn') as 'ok' | 'warn',
    }),
    [storageMode],
  );
  const cloud = useMemo(
    () => healthNumber(deployHealth.cloudflare),
    [deployHealth.cloudflare],
  );

  const cells: Array<{
    id: string;
    label: string;
    icon: typeof Triangle;
    value: string;
    tone: 'ok' | 'warn' | 'bad' | 'muted';
    onClick?: () => void;
  }> = [
    { id: 'vercel', label: 'DEPLOYS', icon: Triangle, ...vercel, onClick: onOpenDeployments },
    { id: 'uptime', label: 'UPTIME', icon: Activity, ...uptime, onClick: onOpenDeployments },
    { id: 'ci', label: 'CI', icon: GitBranch, ...ci },
    { id: 'cf', label: 'CF', icon: Cloud, ...cloud, onClick: onOpenDeployments },
    { id: 'alerts', label: 'ALERTS', icon: AlertTriangle, ...alerts, onClick: onOpenAlerts },
    { id: 'store', label: 'STORE', icon: Database, ...store },
  ];

  if (compact && !large) {
    return (
      <section
        className="hud-panel hud-corners flex shrink-0 items-stretch overflow-hidden rounded-sm"
        aria-label="Status summary"
      >
        <div className="flex min-w-0 flex-1 divide-x divide-cyan-500/15">
          {cells.map((cell) => {
            const Icon = cell.icon;
            const className = `flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left transition ${
              cell.onClick ? 'cursor-pointer hover:bg-cyan-500/10' : ''
            }`;
            const body = (
              <>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[cell.tone]}`} />
                <Icon className="hidden h-3 w-3 shrink-0 text-cyan-500/80 sm:block" />
                <span className="font-hud-mono hidden text-[8px] tracking-[0.14em] text-slate-500 uppercase xl:inline">
                  {cell.label}
                </span>
                <span
                  className={`font-hud-display text-sm font-bold tabular-nums tracking-wide ${TONE_CLASS[cell.tone]}`}
                >
                  {cell.value}
                </span>
              </>
            );
            if (cell.onClick) {
              return (
                <button key={cell.id} type="button" onClick={cell.onClick} className={className}>
                  {body}
                </button>
              );
            }
            return (
              <div key={cell.id} className={className}>
                {body}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const numClass = large
    ? 'font-hud-display text-3xl font-bold tabular-nums tracking-wider md:text-4xl'
    : 'font-hud-display text-xl font-bold tabular-nums tracking-wider md:text-2xl';

  return (
    <section
      className="hud-panel hud-corners shrink-0 overflow-hidden rounded-sm"
      aria-label="Status summary"
    >
      <div className="grid grid-cols-3 gap-px bg-cyan-500/10 sm:grid-cols-6">
        {cells.map((cell) => {
          const Icon = cell.icon;
          const className = `flex flex-col gap-0.5 bg-[var(--hud-bg-elevated)] px-2.5 py-2 text-left ${
            cell.onClick ? 'cursor-pointer transition hover:bg-cyan-950/40' : ''
          } ${large ? 'py-3' : ''}`;
          const body = (
            <>
              <span className="font-hud-mono flex items-center gap-1 text-[8px] tracking-[0.14em] text-slate-500 uppercase">
                <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[cell.tone]}`} />
                <Icon className="h-3 w-3 text-cyan-500/80" />
                {cell.label}
              </span>
              <span className={`${numClass} ${TONE_CLASS[cell.tone]}`}>{cell.value}</span>
            </>
          );
          if (cell.onClick) {
            return (
              <button key={cell.id} type="button" onClick={cell.onClick} className={className}>
                {body}
              </button>
            );
          }
          return (
            <div key={cell.id} className={className}>
              {body}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function useStatusHeroNoop() {
  return useCallback(() => undefined, []);
}
