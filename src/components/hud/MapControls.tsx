'use client';

import { useEffect, useRef } from 'react';
import { Compass, Pause, Play, RotateCcw, Search, Target } from 'lucide-react';
import type { CiState, RepoSummary } from '@/lib/github/types';
import { getCiMeta } from '@/lib/format';

export interface MapSearchResult {
  repo: RepoSummary;
  reason: string;
}

interface MapControlsProps {
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  searchResults: MapSearchResult[];
  onPickSearchResult: (repo: RepoSummary) => void;
  focusMode: boolean;
  onFocusModeChange: (on: boolean) => void;
  autoRotate: boolean;
  onAutoRotateChange: (on: boolean) => void;
  onResetView: () => void;
}

export function MapControls({
  searchQuery,
  onSearchQueryChange,
  searchResults,
  onPickSearchResult,
  focusMode,
  onFocusModeChange,
  autoRotate,
  onAutoRotateChange,
  onResetView,
}: MapControlsProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable;

      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
  <>
    <div className="pointer-events-none absolute top-4 left-4 z-30 flex max-w-[min(420px,calc(100%-2rem))] flex-col gap-2">
      <div className="hud-panel pointer-events-auto rounded-sm px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-cyan-400" />
          <h2 className="font-hud-display text-xs font-bold tracking-[0.2em] text-cyan-100 uppercase hud-glow-cyan">
            3D PROJECT CONSTELLATION
          </h2>
        </div>
        <p className="font-hud-mono mt-1 text-[10px] text-slate-400">
          DRAG ORBIT · SCROLL ZOOM · CLICK NODE · <span className="text-cyan-500/90">/ SEARCH</span>
        </p>
      </div>

      <div className="pointer-events-auto relative font-hud-mono">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-cyan-500/80" />
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder="Filter by name, language, CI…"
          className="w-full rounded-sm border border-cyan-400/40 bg-[#030f1e]/92 py-2 pr-3 pl-8 text-[11px] text-cyan-50 placeholder:text-slate-500 focus:border-cyan-300 focus:outline-none"
        />
        {searchQuery.trim() && searchResults.length > 0 && (
          <ul className="absolute top-full right-0 left-0 z-40 mt-1 max-h-48 overflow-y-auto rounded-sm border border-cyan-500/35 bg-[#020a16]/98 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
            {searchResults.slice(0, 8).map(({ repo, reason }) => {
              const ci = getCiMeta(repo.ciStatus);
              return (
                <li key={repo.id}>
                  <button
                    type="button"
                    onClick={() => onPickSearchResult(repo)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left text-[10px] hover:bg-cyan-500/10"
                  >
                    <span className="truncate text-cyan-100">{repo.name}</span>
                    <span className="shrink-0 text-slate-500">{reason}</span>
                    <span className={`shrink-0 text-[9px] uppercase ${ci.textClass}`}>{ci.shortLabel}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center gap-2 font-hud-mono text-[10px]">
        <button
          type="button"
          onClick={onResetView}
          className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/45 bg-[#030f1e]/90 px-2.5 py-1.5 tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-500/20"
          title="Reset view (R)"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={() => onAutoRotateChange(!autoRotate)}
          className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/45 bg-[#030f1e]/90 px-2.5 py-1.5 tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-500/20"
          title="Toggle auto-orbit (Space)"
        >
          {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          <span>{autoRotate ? 'Orbit On' : 'Orbit Off'}</span>
        </button>

        <button
          type="button"
          onClick={() => onFocusModeChange(!focusMode)}
          className={`flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 tracking-wider uppercase transition ${
            focusMode
              ? 'border-cyan-300 bg-cyan-500/25 text-cyan-50'
              : 'border-cyan-400/45 bg-[#030f1e]/90 text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/20'
          }`}
          title="Focus mode — dim unrelated nodes"
        >
          <Target className="h-3 w-3" />
          <span>Focus</span>
        </button>
      </div>
    </div>
  </>
  );
}

export function filterReposForSearch(repos: RepoSummary[], query: string): MapSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const ciTokens: Record<string, CiState> = {
    pass: 'success',
    success: 'success',
    green: 'success',
    fail: 'failure',
    failure: 'failure',
    red: 'failure',
    run: 'pending',
    pending: 'pending',
    building: 'pending',
    neutral: 'neutral',
    none: 'neutral',
  };

  let ciFilter: CiState | null = null;
  for (const [token, state] of Object.entries(ciTokens)) {
    if (q.includes(token)) {
      ciFilter = state;
      break;
    }
  }

  const results: MapSearchResult[] = [];
  for (const repo of repos) {
    const nameMatch =
      repo.name.toLowerCase().includes(q) || repo.fullName.toLowerCase().includes(q);
    const langMatch = (repo.language ?? '').toLowerCase().includes(q);
    const ciMatch = ciFilter ? repo.ciStatus === ciFilter : false;
    if (!nameMatch && !langMatch && !ciMatch) continue;

    const reasons: string[] = [];
    if (nameMatch) reasons.push('name');
    if (langMatch) reasons.push(repo.language ?? 'lang');
    if (ciMatch) reasons.push('CI');
    results.push({ repo, reason: reasons.join(' · ') });
  }

  results.sort((a, b) => b.repo.activityScore - a.repo.activityScore);
  return results;
}