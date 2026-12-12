'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, GitPullRequest, Languages, Users } from 'lucide-react';
import type { RepoInsightsResponse } from '@/lib/hud/types';
import type { RepoSummary } from '@/lib/github/types';

interface RepoInsightsPanelProps {
  repo: RepoSummary | null;
}

export function RepoInsightsPanel({ repo }: RepoInsightsPanelProps) {
  const [data, setData] = useState<RepoInsightsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!repo) {
      setData(null);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/github/repos/${encodeURIComponent(repo!.owner)}/${encodeURIComponent(repo!.name)}/insights`,
          { cache: 'no-store' },
        );
        if (!res.ok) return;
        const payload = (await res.json()) as RepoInsightsResponse;
        if (!cancelled) setData(payload);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [repo]);

  const maxDay = useMemo(() => {
    if (!data) return 1;
    let m = 1;
    for (const week of data.heatmap) {
      for (const d of week.days) m = Math.max(m, d);
    }
    return m;
  }, [data]);

  if (!repo) return null;

  return (
    <div className="hud-panel hud-corners flex min-h-0 flex-col overflow-hidden rounded-sm">
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-cyan-400" />
          <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
            REPO INSIGHTS
          </h3>
        </div>
        <span className="font-hud-mono truncate text-[10px] text-cyan-400/80">{repo.name}</span>
      </div>

      <div className="hud-scroll flex-1 space-y-3 overflow-y-auto p-3 font-hud-mono">
        {loading && !data ? (
          <p className="text-[10px] text-cyan-300">Loading insights…</p>
        ) : !data ? (
          <p className="text-[10px] text-slate-400">Insights unavailable.</p>
        ) : (
          <>
            <div>
              <p className="mb-1.5 text-[9px] tracking-wider text-cyan-500 uppercase">
                Commit heatmap · 12 weeks
              </p>
              <div className="flex gap-0.5 overflow-x-auto pb-1">
                {data.heatmap.map((week) => (
                  <div key={week.week} className="flex flex-col gap-0.5">
                    {week.days.map((count, dayIdx) => {
                      const intensity = count / maxDay;
                      return (
                        <div
                          key={`${week.week}-${dayIdx}`}
                          title={`${count} commits`}
                          className="h-2.5 w-2.5 rounded-[1px]"
                          style={{
                            backgroundColor:
                              count === 0
                                ? 'rgba(8, 47, 73, 0.55)'
                                : `rgba(34, 211, 238, ${0.2 + intensity * 0.8})`,
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[9px] tracking-wider text-cyan-500 uppercase">
                <Languages className="h-3 w-3" /> Languages
              </div>
              <div className="space-y-1">
                {data.languages.slice(0, 6).map((lang) => (
                  <div key={lang.name} className="flex items-center gap-2 text-[10px]">
                    <span className="w-20 truncate text-cyan-100">{lang.name}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cyan-950">
                      <div
                        className="h-full rounded-full bg-cyan-400"
                        style={{ width: `${lang.percent}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-slate-400">{lang.percent}%</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2">
                <div className="flex items-center gap-1 text-cyan-500">
                  <GitPullRequest className="h-3 w-3" /> Open PRs
                </div>
                <p className="mt-1 text-lg text-cyan-50">{data.openPrCount}</p>
                <p className="text-[9px] text-slate-500">
                  avg age{' '}
                  {data.avgPrAgeHours != null ? `${Math.round(data.avgPrAgeHours)}h` : '—'}
                </p>
              </div>
              <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2">
                <div className="flex items-center gap-1 text-cyan-500">
                  <Users className="h-3 w-3" /> Contributors
                </div>
                <p className="mt-1 text-lg text-cyan-50">{data.contributors.length}</p>
                <p className="truncate text-[9px] text-slate-500">
                  {data.contributors[0]?.login ?? '—'}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
