'use client';

import { useMemo, useState } from 'react';
import { FolderGit2, Lock, Globe, Search, Star } from 'lucide-react';
import { formatRelativeTime, getCiMeta } from '@/lib/format';
import type { RepoSummary } from '@/lib/github/types';

interface RepoListSidebarProps {
  repos: RepoSummary[];
  selectedFullName: string | null;
  onSelectRepo: (repo: RepoSummary) => void;
  loading: boolean;
}

type SortKey = 'activity' | 'name' | 'ci';

const CI_SORT_ORDER = { failure: 0, pending: 1, success: 2, neutral: 3 } as const;

export function RepoListSidebar({
  repos,
  selectedFullName,
  onSelectRepo,
  loading,
}: RepoListSidebarProps) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('activity');

  const counts = useMemo(() => {
    let pass = 0;
    let warn = 0;
    let fail = 0;
    for (const r of repos) {
      if (r.ciStatus === 'success') pass += 1;
      else if (r.ciStatus === 'pending') warn += 1;
      else if (r.ciStatus === 'failure') fail += 1;
    }
    return { pass, warn, fail };
  }, [repos]);

  const filteredRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? repos.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.fullName.toLowerCase().includes(q) ||
            (r.language ?? '').toLowerCase().includes(q) ||
            (r.description ?? '').toLowerCase().includes(q),
        )
      : [...repos];

    list.sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name);
      if (sortKey === 'ci') {
        const diff = CI_SORT_ORDER[a.ciStatus] - CI_SORT_ORDER[b.ciStatus];
        if (diff !== 0) return diff;
      }
      return b.activityScore - a.activityScore;
    });
    return list;
  }, [repos, query, sortKey]);

  return (
    <aside className="hud-panel hud-corners flex h-full w-full min-w-0 shrink-0 flex-col overflow-hidden rounded-sm">
      {/* Header */}
      <div className="border-b border-cyan-500/20 px-3.5 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-cyan-400" />
            <h2 className="font-hud-display text-xs font-semibold tracking-[0.18em] text-cyan-100 uppercase">
              REPO FLEET
            </h2>
          </div>
          <span className="font-hud-mono rounded-sm border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-300">
            {repos.length} NODES
          </span>
        </div>

        {/* Fleet CI telemetry strip */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 font-hud-mono text-[10px]">
          <div className="flex items-center justify-between rounded-sm border border-emerald-500/25 bg-emerald-950/20 px-2 py-1">
            <span className="text-emerald-400/80">PASS</span>
            <span className="font-semibold text-emerald-300">{counts.pass}</span>
          </div>
          <div className="flex items-center justify-between rounded-sm border border-amber-500/25 bg-amber-950/20 px-2 py-1">
            <span className="text-amber-400/80">RUN</span>
            <span className="font-semibold text-amber-300">{counts.warn}</span>
          </div>
          <div className="flex items-center justify-between rounded-sm border border-red-500/25 bg-red-950/20 px-2 py-1">
            <span className="text-red-400/80">FAIL</span>
            <span className="font-semibold text-red-300">{counts.fail}</span>
          </div>
        </div>

        {/* Search & sort */}
        <div className="mt-2.5 flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-cyan-500/70" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter repos"
              aria-label="Filter repositories"
              className="w-full rounded-sm border border-slate-700 bg-[#020a15]/85 py-1.5 pr-2 pl-8 text-sm text-cyan-100 placeholder-slate-400 outline-none focus:border-cyan-400/70"
            />
          </div>
          <select
            aria-label="Sort repositories"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="font-hud-mono cursor-pointer rounded-sm border border-cyan-500/25 bg-[#020a15]/90 px-2 py-1.5 text-[10px] text-cyan-200 uppercase outline-none focus:border-cyan-400/70"
          >
            <option value="activity">ACT</option>
            <option value="name">A-Z</option>
            <option value="ci">CI</option>
          </select>
        </div>
      </div>

      {/* Scrollable Repo List */}
      <div className="hud-scroll flex-1 space-y-2 overflow-y-auto p-2.5">
        {loading && repos.length === 0 ? (
          Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="h-20 animate-pulse rounded-sm border border-cyan-500/15 bg-cyan-950/20"
            />
          ))
        ) : filteredRepos.length === 0 ? (
          <div className="rounded-sm border border-cyan-500/20 bg-cyan-950/20 p-4 text-center font-hud-mono text-xs text-slate-400">
            {query ? `No repositories match “${query}”.` : 'No repositories available.'}
          </div>
        ) : (
          filteredRepos.map((repo) => {
            const selected = repo.fullName === selectedFullName;
            const ciMeta = getCiMeta(repo.ciStatus);
            const activityPct = Math.round(repo.activityScore * 100);

            return (
              <button
                key={repo.id}
                type="button"
                onClick={() => onSelectRepo(repo)}
                aria-pressed={selected}
                title={repo.fullName}
                className={`hud-panel-interactive group relative w-full cursor-pointer rounded-sm border p-3 text-left ${
                  selected
                    ? 'border-cyan-300/45 bg-cyan-400/10'
                    : 'border-slate-700/60 bg-[#071323] hover:bg-[#0a2035]'
                }`}
              >
                {selected && (
                  <span
                    className="absolute inset-y-0 left-0 w-[3px] bg-cyan-300 shadow-[0_0_12px_#00e5ff]"
                    aria-hidden="true"
                  />
                )}

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${ciMeta.dotClass}`}
                        title={repo.ciSummary}
                      />
                      <span className="truncate text-sm font-semibold text-white group-hover:text-cyan-200">
                        {repo.name}
                      </span>
                    </div>
                    {repo.description && (
                      <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">
                        {repo.description}
                      </p>
                    )}
                  </div>
                  <span
                    className="shrink-0 text-cyan-500/75"
                    title={repo.private ? 'Private repository' : 'Public repository'}
                  >
                    {repo.private ? (
                      <Lock className="h-3.5 w-3.5 text-amber-300/90" />
                    ) : (
                      <Globe className="h-3.5 w-3.5 text-cyan-400/75" />
                    )}
                  </span>
                </div>

                {/* Meta row */}
                <div className="mt-2.5 flex items-center justify-between gap-2 font-hud-mono text-[10px] text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="rounded-sm border border-cyan-500/25 bg-cyan-950/50 px-1.5 py-0.5 text-cyan-300">
                      {repo.language || 'TEXT'}
                    </span>
                    {repo.stargazersCount > 0 && (
                      <span className="flex items-center gap-0.5 text-cyan-300/80">
                        <Star className="h-2.5 w-2.5" />
                        {repo.stargazersCount}
                      </span>
                    )}
                  </div>
                  <span>{formatRelativeTime(repo.pushedAt)}</span>
                </div>

                {/* Activity energy bar */}
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-cyan-950/80">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${activityPct}%`,
                        background: `linear-gradient(90deg, rgba(0,229,255,0.45), ${ciMeta.hex})`,
                      }}
                    />
                  </div>
                  <span className={`font-hud-mono text-[9px] tracking-wider ${ciMeta.textClass}`}>
                    {ciMeta.shortLabel}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
