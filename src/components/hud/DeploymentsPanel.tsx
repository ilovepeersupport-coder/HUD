'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Cloud,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Globe2,
  KeyRound,
  Loader2,
  Server,
  Triangle,
  XCircle,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/format';
import type {
  CloudflareStatusResponse,
  DeploymentsOverviewResponse,
  DeployProviderHealth,
  UptimeProbeResult,
  UptimeStatusResponse,
  VercelDeploymentState,
  VercelStatusResponse,
} from '@/lib/deployments/types';
import type { RepoSummary } from '@/lib/github/types';

export type DeployHealthSummary = {
  vercel: DeployProviderHealth;
  cloudflare: DeployProviderHealth;
  uptime: 'up' | 'degraded' | 'down' | 'unknown';
};

interface DeploymentsPanelProps {
  repos: RepoSummary[];
  onOpen3DMap: () => void;
  refreshKey: number;
  forceRefresh: boolean;
  onHealthChange?: (health: DeployHealthSummary) => void;
  /** Override root sizing — Full wall passes fill width; rail views keep max 320px. */
  className?: string;
}

type LatencyHistory = Record<string, number[]>;

const LATENCY_HISTORY_LIMIT = 18;

function vercelStateMeta(state: VercelDeploymentState | string | null | undefined) {
  const upper = (state ?? 'UNKNOWN').toUpperCase();
  if (upper === 'READY') {
    return {
      label: 'READY',
      badgeClass: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
      dotClass: 'bg-cyan-400 shadow-[0_0_8px_#00e5ff]',
    };
  }
  if (upper === 'BUILDING' || upper === 'INITIALIZING' || upper === 'QUEUED') {
    return {
      label: upper === 'QUEUED' ? 'QUEUED' : upper === 'INITIALIZING' ? 'INIT' : 'BUILDING',
      badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      dotClass: 'bg-amber-400 shadow-[0_0_8px_#f59e0b]',
    };
  }
  if (upper === 'ERROR') {
    return {
      label: 'ERROR',
      badgeClass: 'border-red-500/55 bg-red-500/15 text-red-200',
      dotClass: 'bg-red-500 shadow-[0_0_8px_#ef4444]',
    };
  }
  if (upper === 'CANCELED') {
    return {
      label: 'CANCELED',
      badgeClass: 'border-slate-500/45 bg-slate-700/30 text-slate-300',
      dotClass: 'bg-slate-400 shadow-[0_0_6px_#94a3b8]',
    };
  }
  return {
    label: 'UNKNOWN',
    badgeClass: 'border-cyan-500/30 bg-cyan-950/50 text-cyan-300/80',
    dotClass: 'bg-cyan-500/70',
  };
}

function providerHealthBadge(health: DeployProviderHealth) {
  switch (health) {
    case 'ok':
      return {
        label: 'NOMINAL',
        className: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
      };
    case 'building':
      return {
        label: 'BUILDING',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
      };
    case 'degraded':
      return {
        label: 'DEGRADED',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
      };
    case 'error':
      return {
        label: 'FAULT',
        className: 'border-red-500/50 bg-red-500/15 text-red-200',
      };
    default:
      return {
        label: 'STANDBY',
        className: 'border-cyan-500/30 bg-cyan-950/50 text-cyan-400',
      };
  }
}

function uptimeBadge(status: UptimeProbeResult['status']) {
  if (status === 'UP') {
    return {
      label: 'UP',
      className: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
      Icon: CheckCircle2,
    };
  }
  if (status === 'DEGRADED') {
    return {
      label: 'DEGRADED',
      className: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      Icon: AlertTriangle,
    };
  }
  return {
    label: 'DOWN',
    className: 'border-red-500/55 bg-red-500/15 text-red-200',
    Icon: XCircle,
  };
}

function LatencySparkline({
  samples,
  status,
}: {
  samples: number[];
  status: UptimeProbeResult['status'];
}) {
  const width = 72;
  const height = 18;
  const stroke =
    status === 'DOWN' ? '#ef4444' : status === 'DEGRADED' ? '#f59e0b' : '#00e5ff';

  if (samples.length < 2) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="rgba(0,229,255,0.25)"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }

  const max = Math.max(...samples, 1);
  const min = Math.min(...samples, 0);
  const range = Math.max(1, max - min);
  const points = samples
    .map((value, index) => {
      const x = (index / (samples.length - 1)) * width;
      const y = height - ((value - min) / range) * (height - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
        style={{ filter: `drop-shadow(0 0 4px ${stroke})` }}
      />
    </svg>
  );
}

function TokenNotConfigured({ envName }: { envName: string }) {
  return (
    <div className="rounded-sm border border-dashed border-cyan-500/30 bg-[#020a16]/75 p-3">
      <div className="flex items-center gap-2 text-[11px] text-cyan-200">
        <KeyRound className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        <span className="font-semibold tracking-wider uppercase">
          TOKEN NOT CONFIGURED // set {envName}
        </span>
      </div>
      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
        Add <span className="text-cyan-300">{envName}</span> in Vercel Project Settings → Environment
        Variables. Tokens never leave the server.
      </p>
    </div>
  );
}

function VercelSection({ data, loading }: { data: VercelStatusResponse | null; loading: boolean }) {
  const health = providerHealthBadge(data?.health ?? 'unconfigured');

  return (
    <div className="rounded-sm border border-cyan-500/25 bg-[#020a16]/80 p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold text-cyan-100">
          <Triangle className="h-3.5 w-3.5 fill-cyan-300/25 text-cyan-300" />
          VERCEL
        </span>
        <span className={`rounded-sm border px-1.5 py-0.5 text-[9px] tracking-wider uppercase ${health.className}`}>
          {loading && !data ? 'SCANNING' : health.label}
        </span>
      </div>

      {!data && loading ? (
        <div className="flex items-center gap-2 py-3 text-[10px] text-cyan-400/80">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Querying Vercel production fleet…
        </div>
      ) : !data?.configured ? (
        <TokenNotConfigured envName="VERCEL_TOKEN" />
      ) : data.error && data.projects.length === 0 ? (
        <div className="rounded-sm border border-red-500/40 bg-red-950/30 p-2.5 text-[10px] text-red-200">
          {data.error}
        </div>
      ) : data.projects.length === 0 ? (
        <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2.5 text-[10px] text-slate-400">
          No Vercel projects found for this token/team.
        </div>
      ) : (
        <div className="space-y-2">
          {data.error && (
            <div className="rounded-sm border border-amber-500/35 bg-amber-950/25 px-2 py-1.5 text-[9px] text-amber-200">
              {data.error}
            </div>
          )}
          {data.projects.slice(0, 6).map((project) => {
            const latest = project.latestProduction ?? project.recentDeployments[0] ?? null;
            const meta = vercelStateMeta(latest?.state);
            return (
              <div
                key={project.id}
                className="rounded-sm border border-cyan-500/20 bg-[#020812]/85 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} />
                      <span className="truncate text-[11px] font-semibold text-cyan-50">
                        {project.name}
                      </span>
                    </div>
                    {project.framework && (
                      <p className="mt-0.5 text-[9px] text-slate-500">{project.framework}</p>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] uppercase ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </div>

                {latest?.commitMessage && (
                  <p className="mt-1.5 line-clamp-1 text-[10px] text-slate-300">
                    {latest.commitMessage}
                  </p>
                )}

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] text-slate-400">
                  {latest?.commitBranch && (
                    <span className="inline-flex items-center gap-1">
                      <GitBranch className="h-2.5 w-2.5 text-cyan-500/80" />
                      {latest.commitBranch}
                    </span>
                  )}
                  {latest?.commitSha && (
                    <span className="inline-flex items-center gap-1">
                      <GitCommitHorizontal className="h-2.5 w-2.5 text-cyan-500/80" />
                      {latest.commitSha}
                    </span>
                  )}
                  {latest?.createdAt && <span>{formatRelativeTime(latest.createdAt)}</span>}
                </div>

                {(project.productionUrl || latest?.url) && (
                  <a
                    href={project.productionUrl ?? latest?.url ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate text-[9px] text-cyan-400 hover:text-cyan-200"
                  >
                    <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">
                      {(project.productionUrl ?? latest?.url ?? '').replace(/^https?:\/\//, '')}
                    </span>
                  </a>
                )}

                {project.recentDeployments.length > 1 && (
                  <div className="mt-2 border-t border-cyan-500/15 pt-1.5">
                    <p className="mb-1 text-[8px] tracking-[0.16em] text-cyan-500/70 uppercase">
                      LAST {Math.min(5, project.recentDeployments.length)} DEPLOYS
                    </p>
                    <div className="space-y-1">
                      {project.recentDeployments.slice(0, 5).map((dep) => {
                        const depMeta = vercelStateMeta(dep.state);
                        return (
                          <div
                            key={dep.id}
                            className="flex items-center justify-between gap-2 text-[9px]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${depMeta.dotClass}`} />
                              <span className="truncate text-slate-300">
                                {dep.commitMessage || dep.commitSha || dep.target || dep.id.slice(0, 8)}
                              </span>
                            </span>
                            <span className="shrink-0 text-slate-500">
                              {formatRelativeTime(dep.createdAt)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CloudflareSection({
  data,
  loading,
}: {
  data: CloudflareStatusResponse | null;
  loading: boolean;
}) {
  const health = providerHealthBadge(data?.health ?? 'unconfigured');

  return (
    <div className="rounded-sm border border-cyan-500/25 bg-[#020a16]/80 p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold text-cyan-100">
          <Cloud className="h-3.5 w-3.5 text-sky-400" />
          CLOUDFLARE
        </span>
        <span className={`rounded-sm border px-1.5 py-0.5 text-[9px] tracking-wider uppercase ${health.className}`}>
          {loading && !data ? 'SCANNING' : health.label}
        </span>
      </div>

      {!data && loading ? (
        <div className="flex items-center gap-2 py-3 text-[10px] text-cyan-400/80">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Querying Cloudflare edge fleet…
        </div>
      ) : !data?.configured ? (
        <TokenNotConfigured envName="CF_API_TOKEN" />
      ) : (
        <div className="space-y-2.5">
          {data.error && (
            <div className="rounded-sm border border-red-500/40 bg-red-950/30 p-2.5 text-[10px] text-red-200">
              {data.error}
            </div>
          )}

          {data.warnings.length > 0 && (
            <div className="space-y-1">
              {data.warnings.slice(0, 3).map((warning) => (
                <div
                  key={warning}
                  className="rounded-sm border border-amber-500/30 bg-amber-950/20 px-2 py-1 text-[9px] text-amber-200"
                >
                  {warning}
                </div>
              ))}
            </div>
          )}

          {data.zones.length > 0 && (
            <div>
              <p className="mb-1.5 text-[8px] tracking-[0.16em] text-cyan-500/75 uppercase">
                DNS ZONES
              </p>
              <div className="space-y-1.5">
                {data.zones.slice(0, 6).map((zone) => {
                  const active = zone.status === 'active' && !zone.paused;
                  return (
                    <div
                      key={zone.id}
                      className="flex items-center justify-between gap-2 rounded-sm border border-cyan-500/15 bg-[#020812]/85 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11px] text-cyan-100">{zone.name}</p>
                        {zone.plan && (
                          <p className="text-[9px] text-slate-500">{zone.plan}</p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] uppercase ${
                          active
                            ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                            : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                        }`}
                      >
                        {zone.paused ? 'PAUSED' : zone.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {data.pages.length > 0 && (
            <div>
              <p className="mb-1.5 text-[8px] tracking-[0.16em] text-cyan-500/75 uppercase">
                PAGES PROJECTS
              </p>
              <div className="space-y-1.5">
                {data.pages.slice(0, 5).map((project) => {
                  const st = project.latestDeployment?.status?.toUpperCase() ?? 'UNKNOWN';
                  const ok = st === 'SUCCESS';
                  const building = st === 'ACTIVE' || st === 'IDLE' || st === 'BUILDING';
                  return (
                    <div
                      key={project.name}
                      className="rounded-sm border border-cyan-500/15 bg-[#020812]/85 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-cyan-100">{project.name}</span>
                        <span
                          className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] uppercase ${
                            ok
                              ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                              : building
                                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                                : 'border-red-500/45 bg-red-500/15 text-red-200'
                          }`}
                        >
                          {st}
                        </span>
                      </div>
                      {project.latestDeployment?.commitMessage && (
                        <p className="mt-1 line-clamp-1 text-[9px] text-slate-400">
                          {project.latestDeployment.commitMessage}
                        </p>
                      )}
                      <div className="mt-1 flex items-center justify-between text-[9px] text-slate-500">
                        <span>{project.latestDeployment?.branch || project.productionBranch || '—'}</span>
                        <span>
                          {project.latestDeployment?.createdAt
                            ? formatRelativeTime(project.latestDeployment.createdAt)
                            : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {data.workers.length > 0 && (
            <div>
              <p className="mb-1.5 text-[8px] tracking-[0.16em] text-cyan-500/75 uppercase">
                WORKERS SCRIPTS
              </p>
              <div className="space-y-1">
                {data.workers.slice(0, 6).map((worker) => (
                  <div
                    key={worker.id}
                    className="flex items-center justify-between gap-2 rounded-sm border border-cyan-500/15 bg-[#020812]/85 px-2.5 py-1.5 text-[10px]"
                  >
                    <span className="truncate text-cyan-100">{worker.name}</span>
                    <span className="shrink-0 text-[9px] text-slate-500">
                      {worker.modifiedOn ? formatRelativeTime(worker.modifiedOn) : 'LIVE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.zones.length === 0 &&
            data.pages.length === 0 &&
            data.workers.length === 0 &&
            !data.error && (
              <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2.5 text-[10px] text-slate-400">
                No Cloudflare zones, pages, or workers returned for this token.
              </div>
            )}
        </div>
      )}
    </div>
  );
}

function UptimeSection({
  data,
  loading,
  latencyHistory,
}: {
  data: UptimeStatusResponse | null;
  loading: boolean;
  latencyHistory: LatencyHistory;
}) {
  const healthLabel =
    data?.health === 'up'
      ? { label: 'ALL UP', className: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300' }
      : data?.health === 'degraded'
        ? { label: 'DEGRADED', className: 'border-amber-400/45 bg-amber-500/15 text-amber-200' }
        : data?.health === 'down'
          ? { label: 'DOWN', className: 'border-red-500/50 bg-red-500/15 text-red-200' }
          : { label: 'PROBE', className: 'border-cyan-500/30 bg-cyan-950/50 text-cyan-400' };

  return (
    <div className="rounded-sm border border-cyan-500/25 bg-[#030c1a]/85 p-3">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-cyan-200 uppercase">
          <Activity className="h-3.5 w-3.5 text-cyan-400" />
          TABWYN UPTIME
        </span>
        <span className={`rounded-sm border px-1.5 py-0.5 text-[9px] tracking-wider uppercase ${healthLabel.className}`}>
          {loading && !data ? 'CHECKING' : healthLabel.label}
        </span>
      </div>

      {!data && loading ? (
        <div className="flex items-center gap-2 py-3 text-[10px] text-cyan-400/80">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Probing Tabwyn endpoints…
        </div>
      ) : !data || data.probes.length === 0 ? (
        <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2.5 text-[10px] text-slate-400">
          No uptime targets configured.
        </div>
      ) : (
        <div className="space-y-2">
          {data.probes.map((probe) => {
            const badge = uptimeBadge(probe.status);
            const Icon = badge.Icon;
            const samples = latencyHistory[probe.url] ?? [];
            return (
              <div
                key={probe.url}
                className="rounded-sm border border-cyan-500/15 bg-[#020812]/85 px-2.5 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-cyan-100">
                      <Globe2 className="h-3 w-3 shrink-0 text-cyan-500/70" />
                      <span className="truncate font-semibold">{probe.name}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[9px] text-slate-500">{probe.host}</p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[9px] tracking-wider uppercase ${badge.className}`}
                  >
                    <Icon className="h-3 w-3" />
                    {badge.label}
                  </span>
                </div>

                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="space-y-0.5 text-[9px] text-slate-400">
                    <div>
                      HTTP{' '}
                      <span className="text-cyan-200">
                        {probe.statusCode ?? '—'}
                      </span>{' '}
                      · {probe.method}
                    </div>
                    <div>
                      LATENCY{' '}
                      <span className="text-cyan-200">
                        {probe.latencyMs !== null ? `${probe.latencyMs} ms` : '—'}
                      </span>
                    </div>
                    <div>CHECKED {formatRelativeTime(probe.checkedAt)}</div>
                    {probe.error && (
                      <div className="text-red-300">{probe.error}</div>
                    )}
                  </div>
                  <LatencySparkline samples={samples} status={probe.status} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DeploymentsPanel({
  repos,
  onOpen3DMap,
  refreshKey,
  forceRefresh,
  onHealthChange,
  className,
}: DeploymentsPanelProps) {
  const [data, setData] = useState<DeploymentsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [latencyHistory, setLatencyHistory] = useState<LatencyHistory>({});
  const onHealthChangeRef = useRef(onHealthChange);
  onHealthChangeRef.current = onHealthChange;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/deployments/overview${forceRefresh ? '?force=1' : ''}`,
          { cache: 'no-store' },
        );
        if (!res.ok) return;
        const payload = (await res.json()) as DeploymentsOverviewResponse;
        if (cancelled) return;

        setData(payload);
        setLatencyHistory((prev) => {
          const next: LatencyHistory = { ...prev };
          for (const probe of payload.uptime.probes) {
            if (probe.latencyMs === null) continue;
            const existing = next[probe.url] ?? [];
            next[probe.url] = [...existing, probe.latencyMs].slice(-LATENCY_HISTORY_LIMIT);
          }
          return next;
        });

        onHealthChangeRef.current?.({
          vercel: payload.vercel.health,
          cloudflare: payload.cloudflare.health,
          uptime: payload.uptime.health,
        });
      } catch {
        // Keep last known telemetry on transient network failure
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey, forceRefresh]);

  const nodeCountLabel = useMemo(
    () => `${repos.length} NODE${repos.length === 1 ? '' : 'S'} · WEBGL2`,
    [repos.length],
  );

  return (
    <aside
      className={
        className ??
        'hidden h-full w-full max-w-[320px] min-w-0 shrink-0 flex-col gap-3 overflow-hidden xl:flex'
      }
    >
      {/* Quick-launch 3D Holographic Orbital Radar Preview */}
      <button
        type="button"
        onClick={onOpen3DMap}
        className="hud-panel hud-corners hud-panel-interactive group relative shrink-0 cursor-pointer overflow-hidden rounded-sm p-3.5 text-left"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Box className="h-4 w-4 text-cyan-400" />
            <h2 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
              3D PROJECT MAP
            </h2>
          </div>
          <span className="font-hud-mono rounded-sm border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 text-[9px] text-cyan-200 uppercase group-hover:bg-cyan-400/25">
            LAUNCH
          </span>
        </div>

        <div className="relative mt-2.5 flex h-28 items-center justify-center overflow-hidden rounded-sm border border-cyan-500/20 bg-[#020914]/90">
          <svg viewBox="0 0 260 110" className="h-full w-full">
            <ellipse
              cx="130"
              cy="56"
              rx="105"
              ry="34"
              fill="none"
              stroke="rgba(0, 229, 255, 0.25)"
              strokeWidth="1"
              strokeDasharray="6 4"
            />
            <ellipse
              cx="130"
              cy="56"
              rx="68"
              ry="22"
              fill="none"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="1"
            />
            <circle
              cx="130"
              cy="56"
              r="10"
              fill="rgba(0, 229, 255, 0.22)"
              stroke="#00e5ff"
              strokeWidth="1.5"
            />
            <circle cx="130" cy="56" r="3.5" fill="#dff6ff" />
            {repos.slice(0, 6).map((repo, idx) => {
              const angle = (idx / Math.max(repos.length, 1)) * Math.PI * 2 + 0.4;
              const rx = idx % 2 === 0 ? 68 : 102;
              const ry = idx % 2 === 0 ? 22 : 33;
              const x = 130 + Math.cos(angle) * rx;
              const y = 56 + Math.sin(angle) * ry;
              const color =
                repo.ciStatus === 'success'
                  ? '#10b981'
                  : repo.ciStatus === 'failure'
                    ? '#ef4444'
                    : repo.ciStatus === 'pending'
                      ? '#f59e0b'
                      : '#00e5ff';
              return (
                <g key={repo.id}>
                  <line
                    x1="130"
                    y1="56"
                    x2={x}
                    y2={y}
                    stroke="rgba(0, 229, 255, 0.22)"
                    strokeWidth="0.9"
                  />
                  <circle cx={x} cy={y} r={3 + repo.activityScore * 2.5} fill={color} />
                </g>
              );
            })}
          </svg>
          <span className="font-hud-mono absolute right-2 bottom-1.5 text-[9px] tracking-widest text-cyan-400/80 uppercase">
            {nodeCountLabel}
          </span>
        </div>
      </button>

      {/* Live Milestone 2 Deployments Panel */}
      <div className="hud-panel hud-corners flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-cyan-400" />
            <h2 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
              DEPLOYMENTS
            </h2>
          </div>
          <span className="font-hud-mono rounded-sm border border-cyan-400/40 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] tracking-widest text-cyan-300 uppercase">
            LIVE
          </span>
        </div>

        <div className="hud-scroll flex-1 space-y-3 overflow-y-auto p-3 font-hud-mono">
          <VercelSection data={data?.vercel ?? null} loading={loading} />
          <CloudflareSection data={data?.cloudflare ?? null} loading={loading} />
          <UptimeSection
            data={data?.uptime ?? null}
            loading={loading}
            latencyHistory={latencyHistory}
          />
        </div>
      </div>
    </aside>
  );
}
