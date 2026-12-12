'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import {
  Compass,
  ExternalLink,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  CircleDot,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { formatRelativeTime, getCiMeta } from '@/lib/format';
import type { RepoDetailsApiResponse, RepoSummary } from '@/lib/github/types';

const ProjectMap3DScene = dynamic(
  () => import('./ProjectMap3DScene').then((mod) => mod.ProjectMap3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#02070f] font-hud-mono text-xs tracking-[0.2em] text-cyan-300 uppercase">
        CALIBRATING WEBGL2 HOLOGRAPHIC PROJECTION...
      </div>
    ),
  },
);

interface ProjectMap3DProps {
  repos: RepoSummary[];
  selectedRepo: RepoSummary | null;
  details: RepoDetailsApiResponse | null;
  onSelectRepo: (repo: RepoSummary) => void;
  onInspectRepo: () => void;
  reducedMotion: boolean;
}

export function ProjectMap3D({
  repos,
  selectedRepo,
  details,
  onSelectRepo,
  onInspectRepo,
  reducedMotion,
}: ProjectMap3DProps) {
  const [autoRotate, setAutoRotate] = useState(!reducedMotion);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);

  function handleSelectAndFocus(repo: RepoSummary) {
    onSelectRepo(repo);
    setFocusTrigger((n) => n + 1);
  }

  const activeRepo = details?.repo ?? selectedRepo;
  const ciMeta = activeRepo ? getCiMeta(details?.ci.state ?? activeRepo.ciStatus) : null;

  return (
    <section className="hud-panel hud-corners relative h-full min-h-0 flex-1 overflow-hidden rounded-sm">
      {/* Live R3F 3D Canvas */}
      <ProjectMap3DScene
        repos={repos}
        selectedFullName={selectedRepo?.fullName ?? null}
        onSelectRepo={handleSelectAndFocus}
        focusTrigger={focusTrigger}
        resetTrigger={resetTrigger}
        autoRotate={autoRotate}
        reducedMotion={reducedMotion}
      />

      {/* Top-Left HUD Control Bar */}
      <div className="pointer-events-none absolute top-4 left-4 z-30 flex flex-col gap-2">
        <div className="hud-panel pointer-events-auto rounded-sm px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-cyan-400" />
            <h2 className="font-hud-display text-xs font-bold tracking-[0.2em] text-cyan-100 uppercase hud-glow-cyan">
              3D PROJECT CONSTELLATION
            </h2>
          </div>
          <p className="font-hud-mono mt-1 text-[10px] text-slate-400">
            DRAG TO ORBIT · SCROLL TO ZOOM · CLICK NODE TO FOCUS
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 font-hud-mono text-[10px]">
          <button
            type="button"
            onClick={() => setResetTrigger((n) => n + 1)}
            className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/45 bg-[#030f1e]/90 px-2.5 py-1.5 tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-500/20"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset View</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/45 bg-[#030f1e]/90 px-2.5 py-1.5 tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-500/20"
          >
            {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{autoRotate ? 'Auto-Orbit On' : 'Auto-Orbit Off'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Left Holographic Legend */}
      <div className="hud-panel pointer-events-auto absolute bottom-4 left-4 z-30 rounded-sm px-3.5 py-2.5 font-hud-mono text-[10px]">
        <p className="mb-1.5 text-[9px] tracking-[0.2em] text-cyan-400/80 uppercase">
          NODE ENCODING // CI COLOR & ACTIVITY SCALE
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
            PASS
          </span>
          <span className="flex items-center gap-1.5 text-amber-300">
            <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
            RUNNING
          </span>
          <span className="flex items-center gap-1.5 text-red-300">
            <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
            FAIL
          </span>
          <span className="flex items-center gap-1.5 text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#00e5ff]" />
            NO CI
          </span>
          <span className="text-slate-400">· SIZE & GLOW = RECENT ACTIVITY</span>
        </div>
      </div>

      {/* Top-Right Focused Repo Telemetry Card */}
      {activeRepo && ciMeta && (
        <aside className="hud-panel hud-corners absolute top-4 right-4 z-30 w-[330px] rounded-sm p-4 font-hud-mono">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[9px] tracking-[0.22em] text-cyan-400/80 uppercase">
                FOCUSED NODE TELEMETRY
              </p>
              <h3 className="font-hud-display mt-0.5 truncate text-sm font-bold text-cyan-50 hud-glow-cyan">
                {activeRepo.name}
              </h3>
            </div>
            <span
              className={`shrink-0 rounded-sm border px-2 py-0.5 text-[9px] uppercase ${ciMeta.badgeClass}`}
            >
              {ciMeta.shortLabel}
            </span>
          </div>

          {activeRepo.description && (
            <p className="mt-2 line-clamp-2 font-sans text-xs text-slate-300">
              {activeRepo.description}
            </p>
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
          </div>

          <div className="mt-2.5 flex items-center justify-between border-y border-cyan-500/15 py-2 text-[10px] text-slate-300">
            <span className="flex items-center gap-1">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-cyan-400" />
              {details?.commits.length ?? 0} commits
            </span>
            <span className="flex items-center gap-1">
              <GitPullRequest className="h-3.5 w-3.5 text-cyan-400" />
              {details?.pulls.length ?? 0} PRs
            </span>
            <span className="flex items-center gap-1">
              <CircleDot className="h-3.5 w-3.5 text-cyan-400" />
              {details?.issues.length ?? 0} issues
            </span>
          </div>

          {details && details.commits.length > 0 && (
            <div className="mt-2.5">
              <p className="text-[9px] tracking-[0.18em] text-cyan-500/80 uppercase">
                LATEST COMMIT
              </p>
              <p className="mt-1 line-clamp-2 text-[11px] text-cyan-100">
                {details.commits[0].message}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">
                {details.commits[0].shortSha} · {details.commits[0].authorName} ·{' '}
                {formatRelativeTime(details.commits[0].date)}
              </p>
            </div>
          )}

          <div className="mt-3.5 flex items-center gap-2">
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
        </aside>
      )}
    </section>
  );
}
