'use client';

import {
  Cloud,
  ExternalLink,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  CircleDot,
  Rocket,
  Server,
} from 'lucide-react';
import { formatRelativeTime, getCiMeta } from '@/lib/format';
import type { VercelProjectSummary } from '@/lib/deployments/types';
import type { RepoDetailsApiResponse, RepoSummary } from '@/lib/github/types';

interface MapSidePanelProps {
  activeRepo: RepoSummary;
  details: RepoDetailsApiResponse | null;
  vercelProject: VercelProjectSummary | null;
  onInspectRepo: () => void;
}

function deployStateBadge(state: string | null | undefined) {
  const upper = (state ?? 'UNKNOWN').toUpperCase();
  if (upper === 'READY') {
    return 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200';
  }
  if (upper === 'BUILDING' || upper === 'QUEUED' || upper === 'INITIALIZING') {
    return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
  }
  if (upper === 'ERROR') {
    return 'border-red-500/55 bg-red-500/15 text-red-300';
  }
  return 'border-slate-500/40 bg-slate-800/40 text-slate-300';
}

export function MapSidePanel({
  activeRepo,
  details,
  vercelProject,
  onInspectRepo,
}: MapSidePanelProps) {
  const ciState = details?.ci.state ?? activeRepo.ciStatus;
  const ciMeta = getCiMeta(ciState);
  const latestDeploy = vercelProject?.latestProduction;

  return (
    <aside className="hud-panel hud-corners absolute top-4 right-4 z-30 flex max-h-[calc(100%-2rem)] w-[min(360px,38vw)] flex-col overflow-hidden rounded-sm font-hud-mono">
      <div className="shrink-0 border-b border-cyan-500/15 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] tracking-[0.22em] text-cyan-400/80 uppercase">NODE TELEMETRY</p>
            <h3 className="font-hud-display mt-0.5 truncate text-sm font-bold text-cyan-50 hud-glow-cyan">
              {activeRepo.name}
            </h3>
            <p className="mt-0.5 truncate text-[10px] text-slate-500">{activeRepo.fullName}</p>
          </div>
          <span className={`shrink-0 rounded-sm border px-2 py-0.5 text-[9px] uppercase ${ciMeta.badgeClass}`}>
            {ciMeta.shortLabel}
          </span>
        </div>

        {activeRepo.description && (
          <p className="mt-2 line-clamp-2 font-sans text-xs text-slate-300">{activeRepo.description}</p>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
          <div className="rounded-sm border border-cyan-500/20 bg-[#020a15]/80 px-2.5 py-1.5">
            <span className="text-slate-500">BRANCH</span>
            <div className="mt-0.5 flex items-center gap-1 text-cyan-200">
              <GitBranch className="h-3 w-3 text-cyan-400" />
              <span className="truncate">{activeRepo.defaultBranch}</span>
            </div>
          </div>
          <div className="rounded-sm border border-cyan-500/20 bg-[#020a15]/80 px-2.5 py-1.5">
            <span className="text-slate-500">ACTIVITY</span>
            <div className="mt-0.5 text-cyan-200">
              {Math.round(activeRepo.activityScore * 100)}% · {formatRelativeTime(activeRepo.pushedAt)}
            </div>
          </div>
          <div className="rounded-sm border border-cyan-500/20 bg-[#020a15]/80 px-2.5 py-1.5">
            <span className="text-slate-500">LANGUAGE</span>
            <div className="mt-0.5 truncate text-cyan-200">{activeRepo.language || '—'}</div>
          </div>
          <div className="rounded-sm border border-cyan-500/20 bg-[#020a15]/80 px-2.5 py-1.5">
            <span className="text-slate-500">STARS</span>
            <div className="mt-0.5 text-cyan-200">{activeRepo.stargazersCount}</div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-3">
        <div className="flex flex-wrap items-center gap-3 border-b border-cyan-500/15 pb-2.5 text-[10px] text-slate-300">
          <span className="flex items-center gap-1">
            <GitCommitHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            {details?.commits.length ?? '—'} commits
          </span>
          <span className="flex items-center gap-1">
            <GitPullRequest className="h-3.5 w-3.5 text-cyan-400" />
            {details?.pulls.length ?? '—'} PRs
          </span>
          <span className="flex items-center gap-1">
            <CircleDot className="h-3.5 w-3.5 text-cyan-400" />
            {details?.issues.length ?? '—'} issues
          </span>
        </div>

        {details && details.ci.checks.length > 0 && (
          <div className="mt-3">
            <p className="text-[9px] tracking-[0.18em] text-cyan-500/80 uppercase">CI CHECKS</p>
            <ul className="mt-1.5 space-y-1">
              {details.ci.checks.slice(0, 5).map((check) => {
                const checkMeta = getCiMeta(check.state);
                return (
                  <li
                    key={check.id}
                    className="flex items-center justify-between gap-2 rounded-sm border border-cyan-500/10 bg-[#020a15]/60 px-2 py-1 text-[10px]"
                  >
                    <span className="truncate text-cyan-100">{check.name}</span>
                    <span className={`shrink-0 text-[9px] uppercase ${checkMeta.textClass}`}>
                      {checkMeta.shortLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {details && details.commits.length > 0 && (
          <div className="mt-3">
            <p className="text-[9px] tracking-[0.18em] text-cyan-500/80 uppercase">LATEST COMMITS</p>
            <ul className="mt-1.5 space-y-2">
              {details.commits.slice(0, 4).map((commit) => (
                <li key={commit.sha} className="text-[10px]">
                  <a
                    href={commit.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="line-clamp-2 text-cyan-100 hover:text-cyan-50"
                  >
                    {commit.message}
                  </a>
                  <p className="mt-0.5 text-slate-500">
                    {commit.shortSha} · {commit.authorName} · {formatRelativeTime(commit.date)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {details && details.pulls.length > 0 && (
          <div className="mt-3">
            <p className="text-[9px] tracking-[0.18em] text-cyan-500/80 uppercase">OPEN PULL REQUESTS</p>
            <ul className="mt-1.5 space-y-1.5">
              {details.pulls.slice(0, 4).map((pr) => (
                <li key={pr.id}>
                  <a
                    href={pr.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] text-emerald-200/90 hover:text-emerald-100"
                  >
                    #{pr.number} {pr.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {vercelProject && (
          <div className="mt-3 rounded-sm border border-violet-400/25 bg-violet-950/20 p-2.5">
            <div className="flex items-center gap-2 text-[9px] tracking-[0.16em] text-violet-300/90 uppercase">
              <Server className="h-3.5 w-3.5" />
              Vercel · {vercelProject.name}
            </div>
            {latestDeploy ? (
              <div className="mt-2 text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Production</span>
                  <span
                    className={`rounded-sm border px-1.5 py-0.5 text-[9px] uppercase ${deployStateBadge(latestDeploy.state)}`}
                  >
                    {latestDeploy.state}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-slate-300">
                  {latestDeploy.commitMessage || 'No commit message'}
                </p>
                <p className="mt-0.5 text-slate-500">{formatRelativeTime(latestDeploy.createdAt)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {latestDeploy.inspectorUrl && (
                    <a
                      href={latestDeploy.inspectorUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-violet-200 hover:text-violet-100"
                    >
                      <Rocket className="h-3 w-3" />
                      Inspector
                    </a>
                  )}
                  {latestDeploy.url && (
                    <a
                      href={`https://${latestDeploy.url}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-100"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Deploy URL
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[10px] text-slate-400">No production deployment on record.</p>
            )}
          </div>
        )}

        {!vercelProject && (
          <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-500">
            <Cloud className="h-3.5 w-3.5 text-cyan-600" />
            No linked Vercel project in deploy overview.
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-cyan-500/15 p-4 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onInspectRepo}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-cyan-400/60 bg-cyan-500/20 px-3 py-1.5 text-[10px] font-semibold tracking-wider text-cyan-50 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/30"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open Inspector</span>
          </button>
          <a
            href={activeRepo.htmlUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center rounded-sm border border-cyan-500/35 bg-cyan-950/50 p-1.5 text-cyan-300 hover:border-cyan-300 hover:text-cyan-100"
            title="Open repository on GitHub"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </aside>
  );
}
