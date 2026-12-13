import { Activity, AlertTriangle, Cloud, Database, GitBranch, Triangle } from 'lucide-react';
import type { DeployHealthSummary } from './DeploymentsPanel';
import type { RepoSummary } from '@/lib/github/types';

interface StatusHeroProps {
  deployHealth: DeployHealthSummary;
  alertCount: number;
  storageMode: 'upstash' | 'ephemeral';
  repos: RepoSummary[];
  large: boolean;
  onOpenAlerts: () => void;
  onOpenDeployments: () => void;
}

const good = 'text-emerald-300';
const warn = 'text-amber-300';
const bad = 'text-red-300';
const muted = 'text-slate-400';

function health(state: DeployHealthSummary[keyof DeployHealthSummary]) {
  switch (state) {
    case 'up':
      return { value: 'Online', tone: good };
    case 'ok':
      return { value: 'Ready', tone: good };
    case 'building':
      return { value: 'Building', tone: warn };
    case 'degraded':
      return { value: 'Degraded', tone: warn };
    case 'error':
      return { value: 'Error', tone: bad };
    case 'down':
      return { value: 'Down', tone: bad };
    case 'unconfigured':
      return { value: 'Not set', tone: muted };
    default:
      return { value: 'Waiting', tone: muted };
  }
}

function ciRollup(repos: RepoSummary[]) {
  const counts = { failure: 0, pending: 0, success: 0, neutral: 0 };
  for (const repo of repos) counts[repo.ciStatus]++;
  if (counts.failure) return { value: `${counts.failure} failed`, tone: bad };
  if (counts.pending) return { value: `${counts.pending} pending`, tone: warn };
  if (counts.success) return { value: `${counts.success} passed`, tone: good };
  return { value: 'No checks', tone: muted };
}

export function StatusHero({
  deployHealth,
  alertCount,
  storageMode,
  repos,
  large,
  onOpenAlerts,
  onOpenDeployments,
}: StatusHeroProps) {
  const cells: {
    label: string;
    Icon: typeof Activity;
    value: string;
    tone: string;
    action?: () => void;
  }[] = [
    { label: 'Vercel', Icon: Triangle, ...health(deployHealth.vercel), action: onOpenDeployments },
    {
      label: 'Cloudflare',
      Icon: Cloud,
      ...health(deployHealth.cloudflare),
      action: onOpenDeployments,
    },
    { label: 'Uptime', Icon: Activity, ...health(deployHealth.uptime), action: onOpenDeployments },
    { label: 'Fleet CI', Icon: GitBranch, ...ciRollup(repos) },
    {
      label: 'Alerts',
      Icon: AlertTriangle,
      value: `${alertCount} active`,
      tone: alertCount ? bad : good,
      action: onOpenAlerts,
    },
    {
      label: 'Store',
      Icon: Database,
      value: storageMode === 'upstash' ? 'Redis' : 'Memory',
      tone: 'text-cyan-200',
    },
  ];

  return (
    <section
      className={`hud-panel hud-summary ${large ? 'hud-summary-large' : ''}`}
      aria-label="Status summary"
    >
      {cells.map(({ label, Icon, value, tone, action }) => {
        const body = (
          <>
            <Icon size={18} aria-hidden="true" />
            <span className="font-hud-mono">{label}</span>
            <strong className={tone}>{value}</strong>
          </>
        );
        return action ? (
          <button key={label} type="button" onClick={action}>
            {body}
          </button>
        ) : (
          <div key={label}>{body}</div>
        );
      })}
    </section>
  );
}
