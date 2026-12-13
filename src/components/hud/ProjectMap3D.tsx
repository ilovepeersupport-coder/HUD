'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DeploymentsOverviewResponse, VercelProjectSummary } from '@/lib/deployments/types';
import type { TimelineResponse } from '@/lib/hud/types';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';
import type { RepoDetailsApiResponse, RepoSummary } from '@/lib/github/types';
import { MapControls, filterReposForSearch } from './MapControls';
import { MapSidePanel } from './MapSidePanel';

export const ProjectMap3DScene = dynamic(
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

export interface MapPulseEvent {
  id: string;
  fromKey: string;
  toKey: string;
  at: number;
}

export function matchVercelProject(
  repo: RepoSummary,
  projects: VercelProjectSummary[],
): VercelProjectSummary | null {
  const name = repo.name.toLowerCase();
  const exact = projects.find((p) => p.name.toLowerCase() === name);
  if (exact) return exact;
  return (
    projects.find(
      (p) => p.name.toLowerCase().includes(name) || name.includes(p.name.toLowerCase()),
    ) ?? null
  );
}

interface ProjectMap3DProps {
  repos: RepoSummary[];
  selectedRepo: RepoSummary | null;
  details: RepoDetailsApiResponse | null;
  onSelectRepo: (repo: RepoSummary) => void;
  onInspectRepo: () => void;
  reducedMotion: boolean;
  missions?: JarvisCommandRecord[];
  onSelectBot?: (name: string) => void;
  idleTour?: boolean;
  pulseEvents?: MapPulseEvent[];
  deployOverview?: DeploymentsOverviewResponse | null;
}

const TIMELINE_POLL_MS = 18_000;

export function ProjectMap3D({
  repos,
  selectedRepo,
  details,
  onSelectRepo,
  onInspectRepo,
  reducedMotion,
  missions = [],
  onSelectBot,
  idleTour = false,
  pulseEvents: pulseEventsProp,
  deployOverview: deployOverviewProp,
}: ProjectMap3DProps) {
  const [autoRotate, setAutoRotate] = useState(!reducedMotion);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectionCleared, setSelectionCleared] = useState(false);
  const [deployOverview, setDeployOverview] = useState<DeploymentsOverviewResponse | null>(
    deployOverviewProp ?? null,
  );
  const [pulseQueue, setPulseQueue] = useState<MapPulseEvent[]>([]);
  const [idleTourIndex, setIdleTourIndex] = useState(0);
  const [minimapDots, setMinimapDots] = useState<
    Array<{ id: number; nx: number; nz: number; selected: boolean; ci: string }>
  >([]);

  const lastInteractionRef = useRef(Date.now());
  const seenTimelineRef = useRef<Set<string>>(new Set());
  const effectiveSelected = selectionCleared ? null : selectedRepo;

  useEffect(() => {
    setSelectionCleared(false);
  }, [selectedRepo?.fullName]);

  useEffect(() => {
    setAutoRotate(!reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (deployOverviewProp) {
      setDeployOverview(deployOverviewProp);
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/deployments/overview', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as DeploymentsOverviewResponse;
        if (!cancelled) setDeployOverview(data);
      } catch {
        // overview optional
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [deployOverviewProp]);

  const searchResults = useMemo(
    () => filterReposForSearch(repos, searchQuery),
    [repos, searchQuery],
  );

  const vercelProjectForSelected = useMemo(() => {
    if (!effectiveSelected || !deployOverview?.vercel.projects) return null;
    return matchVercelProject(effectiveSelected, deployOverview.vercel.projects);
  }, [effectiveSelected, deployOverview]);

  const bumpInteraction = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  const handleSelectAndFocus = useCallback(
    (repo: RepoSummary) => {
      bumpInteraction();
      setSelectionCleared(false);
      onSelectRepo(repo);
      setFocusTrigger((n) => n + 1);
    },
    [bumpInteraction, onSelectRepo],
  );

  const handlePickSearch = useCallback(
    (repo: RepoSummary) => {
      setSearchQuery('');
      handleSelectAndFocus(repo);
    },
    [handleSelectAndFocus],
  );

  const replayRepoToKey = useCallback(
    (repoName: string) => `repo:${repoName.toLowerCase()}`,
    [],
  );

  useEffect(() => {
    if (pulseEventsProp?.length) {
      setPulseQueue((q) => [...q, ...pulseEventsProp]);
    }
  }, [pulseEventsProp]);

  useEffect(() => {
    let cancelled = false;
    async function pollTimeline() {
      try {
        const res = await fetch('/api/timeline', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as TimelineResponse;
        const fresh: MapPulseEvent[] = [];
        for (const item of data.items.slice(0, 12)) {
          if (seenTimelineRef.current.has(item.id)) continue;
          seenTimelineRef.current.add(item.id);
          const repo = repos.find(
            (r) =>
              item.detail.toLowerCase().includes(r.name.toLowerCase()) ||
              item.title.toLowerCase().includes(r.name.toLowerCase()),
          );
          if (!repo) continue;
          const repoKey = replayRepoToKey(repo.name);
          const target =
            item.type === 'deploy'
              ? `vercel:${matchVercelProject(repo, deployOverview?.vercel.projects ?? [])?.name ?? 'core'}`
              : 'core';
          fresh.push({ id: item.id, fromKey: repoKey, toKey: target, at: Date.now() });
        }
        if (!cancelled && fresh.length) {
          setPulseQueue((q) => [...q, ...fresh]);
        }
      } catch {
        // ignore
      }
    }
    void pollTimeline();
    const timer = window.setInterval(() => void pollTimeline(), TIMELINE_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [repos, deployOverview, replayRepoToKey]);

  useEffect(() => {
    if (!idleTour || reducedMotion || repos.length === 0) return;

    const timer = window.setInterval(() => {
      if (Date.now() - lastInteractionRef.current < 12_000) return;
      setIdleTourIndex((idx) => {
        const next = (idx + 1) % repos.length;
        const repo = repos[next];
        if (repo) {
          onSelectRepo(repo);
          setFocusTrigger((n) => n + 1);
          setSelectionCleared(false);
        }
        return next;
      });
    }, 8000);

    return () => window.clearInterval(timer);
  }, [idleTour, reducedMotion, repos, onSelectRepo]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA';

      if (typing && e.key !== 'Escape') return;

      if (e.key === 'f' || e.key === 'F') {
        if (typing) return;
        if (effectiveSelected) {
          e.preventDefault();
          setFocusTrigger((n) => n + 1);
          bumpInteraction();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (typing) return;
        e.preventDefault();
        setResetTrigger((n) => n + 1);
        bumpInteraction();
      } else if (e.key === ' ' && !typing) {
        e.preventDefault();
        setAutoRotate((v) => !v);
        bumpInteraction();
      } else if (e.key === 'Escape') {
        setSelectionCleared(true);
        setSearchQuery('');
        bumpInteraction();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [effectiveSelected, bumpInteraction]);

  const activeRepo = details?.repo ?? effectiveSelected;

  return (
    <section
      className="hud-panel hud-corners relative h-full min-h-0 flex-1 overflow-hidden rounded-sm"
      onPointerDown={bumpInteraction}
    >
      {/* Mobile / tablet fallback — 3D canvas is heavy on small screens */}
      <div className="hud-scroll absolute inset-0 z-10 overflow-y-auto bg-[#02070f] p-3 md:hidden">
        <p className="font-hud-mono mb-3 text-[10px] tracking-[0.16em] text-cyan-500 uppercase">
          Constellation list · rotate device for 3D
        </p>
        <ul className="space-y-2 font-hud-mono">
          {repos.map((repo) => (
            <li key={repo.fullName}>
              <button
                type="button"
                onClick={() => handleSelectAndFocus(repo)}
                className={`flex w-full cursor-pointer flex-col rounded-sm border px-3 py-2.5 text-left transition ${
                  effectiveSelected?.fullName === repo.fullName
                    ? 'border-cyan-300/70 bg-cyan-500/15'
                    : 'border-cyan-500/20 bg-[#020a15]/85 hover:border-cyan-400/45'
                }`}
              >
                <span className="truncate text-xs text-cyan-50">{repo.name}</span>
                <span className="mt-0.5 truncate text-[10px] text-slate-500">
                  {repo.language || 'n/a'} · CI {repo.ciStatus} ·{' '}
                  {Math.round(repo.activityScore * 100)}% activity
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="absolute inset-0 hidden md:block">
      <ProjectMap3DScene
        repos={repos}
        selectedFullName={effectiveSelected?.fullName ?? null}
        onSelectRepo={handleSelectAndFocus}
        focusTrigger={focusTrigger}
        resetTrigger={resetTrigger}
        autoRotate={autoRotate}
        reducedMotion={reducedMotion}
        focusMode={focusMode}
        deployOverview={deployOverview}
        missions={missions}
        onSelectBot={onSelectBot}
        pulseQueue={pulseQueue}
        onPulseConsumed={(ids) =>
          setPulseQueue((q) => q.filter((p) => !ids.includes(p.id)))
        }
        onMinimapSync={setMinimapDots}
        idleTourHighlightIndex={idleTour && !reducedMotion ? idleTourIndex : -1}
      />
      </div>

      <div className="hidden md:contents">
      <MapControls
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchResults={searchResults}
        onPickSearchResult={handlePickSearch}
        focusMode={focusMode}
        onFocusModeChange={setFocusMode}
        autoRotate={autoRotate}
        onAutoRotateChange={setAutoRotate}
        onResetView={() => setResetTrigger((n) => n + 1)}
      />

      {/* Minimap */}
      <div className="pointer-events-none absolute right-4 bottom-4 z-20 flex flex-col items-end gap-2">
        <div className="hud-panel pointer-events-auto rounded-sm px-3 py-2.5 font-hud-mono text-[10px]">
          <p className="mb-1.5 text-[9px] tracking-[0.2em] text-cyan-400/80 uppercase">
            TACTICAL MINIMAP
          </p>
          <svg viewBox="0 0 120 120" className="h-[88px] w-[88px] text-cyan-400/30">
            <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="0.6" />
            <circle cx="60" cy="60" r="4" fill="#00e5ff" opacity="0.85" />
            {minimapDots.map((dot) => (
              <circle
                key={dot.id}
                cx={60 + dot.nx * 48}
                cy={60 + dot.nz * 48}
                r={dot.selected ? 3.2 : 2.2}
                fill={
                  dot.ci === 'failure'
                    ? '#ef4444'
                    : dot.ci === 'pending'
                      ? '#f59e0b'
                      : dot.ci === 'success'
                        ? '#10b981'
                        : '#38bdf8'
                }
                opacity={dot.selected ? 1 : 0.75}
              />
            ))}
          </svg>
        </div>
      </div>

      {/* Bottom-Left Legend */}
      <div className="hud-panel pointer-events-auto absolute bottom-4 left-4 z-20 max-w-[min(520px,calc(100%-11rem))] rounded-sm px-3.5 py-2.5 font-hud-mono text-[10px]">
        <p className="mb-1.5 text-[9px] tracking-[0.2em] text-cyan-400/80 uppercase">
          ENCODING · CI + DEPLOY HEALTH · CREW RING
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <LegendSwatch color="#10b981" label="NOMINAL" />
          <LegendSwatch color="#f59e0b" label="ACTIVE BUILD" />
          <LegendSwatch color="#ef4444" label="DEGRADED" />
          <LegendSwatch color="#38bdf8" label="NEUTRAL" />
          <span className="text-slate-400">· SIZE = ACTIVITY</span>
          <span className="text-violet-300/90">· VIOLET = VERCEL</span>
          <span className="text-amber-300/90">· AMBER CREW = WORKING</span>
        </div>
        <p className="mt-1.5 text-[9px] text-slate-500">
          F focus · R reset · Space orbit · / search · Esc clear
        </p>
      </div>

      {activeRepo && (
        <MapSidePanel
          activeRepo={activeRepo}
          details={effectiveSelected ? details : null}
          vercelProject={vercelProjectForSelected}
          onInspectRepo={onInspectRepo}
        />
      )}
      </div>
    </section>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-slate-200">
      <span className="h-2 w-2 rounded-full shadow-[0_0_8px_currentColor]" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}