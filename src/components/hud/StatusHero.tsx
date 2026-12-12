'use client';

import { useCallback, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  GitBranch,
  Triangle,
} from 'lucide-react';
import type { DeployHealthSummary } from './DeploymentsPanel';
import type { CiState } from '@/lib/github/types';
import type { RepoSummary } from '@/lib/github/types';

interface StatusHeroProps {
  deployHealth: DeployHealthSummary;
  alertCount: number;
  storageMode: 'upstash' | 'ephemeral';
  repos: RepoSummary[];
  large?: boolean;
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

  const numClass = large
    ? 'font-hud-display text-3xl font-bold tabular-nums tracking-wider md:text-4xl'
    : 'font-hud-display text-2xl font-bold tabular-nums tracking-wider md:text-3xl';

  const cells: Array<{
    id: string;
    label: string;
    icon: typeof Triangle;
    value: string;
    tone: 'ok' | 'warn' | 'bad' | 'muted';
    detail?: string;
    onClick?: () => void;
  }> = [
    {
      id: 'vercel',
      label: 'DEPLOYS',
      icon: Triangle,
      ...vercel,
      onClick: onOpenDeployments,
    },
    {
      id: 'uptime',
      label: 'UPTIME',
      icon: Activity,
      ...uptime,
      onClick: onOpenDeployments,
    },
    {
      id: 'ci',
      label: 'CI',
      icon: GitBranch,
      ...ci,
      detail: ci.tone === 'bad' ? 'failing' : ci.tone === 'warn' ? 'pending' : 'passing',
    },
    {
      id: 'alerts',
      label: 'ALERTS',
      icon: AlertTriangle,
      ...alerts,
      onClick: onOpenAlerts,
    },
    {
      id: 'store',
      label: 'STORE',
      icon: Database,
      ...store,
    },
  ];

  const cloud = healthNumber(deployHealth.cloudflare);

  return (
    <section
      className="hud-panel hud-corners shrink-0 overflow-hidden rounded-sm"
      aria-label="Status summary"
    >
      <div className="flex items-center justify-between border-b border-cyan-500/15 px-3 py-1.5">
        <p className="font-hud-mono text-[9px] tracking-[0.2em] text-cyan-500/80 uppercase">
          Command status
        </p>
        <span className="font-hud-mono flex items-center gap-1.5 text-[9px] text-slate-500">
          <Cloud className="h-3 w-3" />
          CF {cloud.value}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-px bg-cyan-500/10 sm:grid-cols-3 lg:grid-cols-5">
        {cells.map((cell) => {
          const Icon = cell.icon;
          const interactive = Boolean(cell.onClick);
          const body = (
            <>
              <span className="font-hud-mono flex items-center gap-1.5 text-[9px] tracking-[0.16em] text-slate-500 uppercase">
                <Icon className="h-3 w-3 text-cyan-500/80" />
                {cell.label}
              </span>
              <span className={`${numClass} ${TONE_CLASS[cell.tone]}`}>{cell.value}</span>
              {'detail' in cell && cell.detail ? (
                <span className="font-hud-mono text-[9px] text-slate-500">{cell.detail}</span>
              ) : cell.id === 'alerts' ? (
                <span className="font-hud-mono text-[9px] text-slate-500">
                  {alertCount > 0 ? 'active' : 'clear'}
                </span>
              ) : cell.id === 'store' ? (
                <span className="font-hud-mono text-[9px] text-slate-500">
                  {storageMode === 'upstash' ? 'redis' : 'ephemeral'}
                </span>
              ) : null}
            </>
          );
          const className = `flex flex-col gap-1 bg-[var(--hud-bg-elevated)] px-3 py-3 text-left ${
            interactive ? 'cursor-pointer transition hover:bg-cyan-950/40' : ''
          } ${large ? 'py-4' : ''}`;
          if (interactive) {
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
      {alertCount === 0 && (
        <div className="hidden items-center gap-1.5 border-t border-cyan-500/10 px-3 py-1 font-hud-mono text-[9px] text-emerald-400/70 sm:flex">
          <CheckCircle2 className="h-3 w-3" />
          All monitored channels nominal
        </div>
      )}
    </section>
  );
}

/** Tiny helper for layout hook consumers that need a stable noop. */
export function useStatusHeroNoop() {
  return useCallback(() => undefined, []);
}
