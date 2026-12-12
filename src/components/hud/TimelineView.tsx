'use client';

import { useEffect, useMemo, useState } from 'react';
import { Filter, GitCommitHorizontal, Radio } from 'lucide-react';
import { formatRelativeTime } from '@/lib/format';
import type { TimelineItem, TimelineItemType, TimelineResponse } from '@/lib/hud/types';
import { PanelEmpty, PanelError, PanelSkeleton } from './PanelStates';

const FILTERS: Array<{ id: 'all' | TimelineItemType; label: string }> = [
  { id: 'all', label: 'ALL' },
  { id: 'commit', label: 'COMMITS' },
  { id: 'pr', label: 'PRS' },
  { id: 'issue', label: 'ISSUES' },
  { id: 'deploy', label: 'DEPLOYS' },
  { id: 'uptime', label: 'UPTIME' },
  { id: 'jarvis', label: 'JARVIS' },
  { id: 'alert', label: 'ALERTS' },
];

const TONE: Record<TimelineItem['tone'], string> = {
  cyan: 'border-cyan-500/30 text-cyan-200',
  emerald: 'border-emerald-500/35 text-emerald-300',
  amber: 'border-amber-500/35 text-amber-200',
  red: 'border-red-500/40 text-red-200',
  slate: 'border-slate-500/30 text-slate-300',
};

interface TimelineViewProps {
  compact?: boolean;
  refreshKey?: number;
}

export function TimelineView({ compact = false, refreshKey = 0 }: TimelineViewProps) {
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/timeline', { cache: 'no-store' });
        if (!res.ok) {
          if (!cancelled) setError(`Timeline uplink failed (${res.status}).`);
          return;
        }
        const payload = (await res.json()) as TimelineResponse;
        if (!cancelled) setData(payload);
      } catch {
        if (!cancelled) setError('Unable to reach timeline API.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const items = useMemo(() => {
    const list = data?.items ?? [];
    if (filter === 'all') return list;
    return list.filter((item) => item.type === filter);
  }, [data, filter]);

  return (
    <section className="hud-panel hud-corners flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-sm">
      <div
        className={`flex items-center justify-between border-b border-cyan-500/20 ${
          compact ? 'px-3 py-2' : 'px-4 py-3'
        }`}
      >
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-cyan-400" />
          <h2 className="font-hud-display text-xs font-semibold tracking-[0.18em] text-cyan-100 uppercase">
            {compact ? 'TIMELINE' : 'UNIFIED ACTIVITY TIMELINE'}
          </h2>
        </div>
        <span className="font-hud-mono text-[10px] tabular-nums text-cyan-400/80">
          {items.length} EVENTS
        </span>
      </div>

      {!compact && (
        <div className="flex flex-wrap gap-1.5 border-b border-cyan-500/15 px-3 py-2">
          <Filter className="mt-1 h-3.5 w-3.5 text-cyan-500/70" />
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`font-hud-mono cursor-pointer rounded-sm border px-2 py-1 text-[9px] tracking-wider uppercase ${
                filter === f.id
                  ? 'border-cyan-300 bg-cyan-500/20 text-cyan-50'
                  : 'border-cyan-500/25 text-cyan-400/80 hover:border-cyan-400/50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      <div className="hud-scroll flex-1 space-y-2 overflow-y-auto p-3 font-hud-mono">
        {loading && !data ? (
          <PanelSkeleton rows={compact ? 3 : 6} />
        ) : error ? (
          <PanelError message={error} />
        ) : items.length === 0 ? (
          <PanelEmpty title="No events" detail="Nothing matched this filter." />
        ) : (
          items.slice(0, compact ? 24 : 200).map((item) => (
            <a
              key={item.id}
              href={item.href || undefined}
              target={item.href ? '_blank' : undefined}
              rel={item.href ? 'noreferrer' : undefined}
              title={`${item.title} — ${item.detail}`}
              className={`block rounded-sm border bg-[#030d1c]/8 p-3 ${TONE[item.tone]} ${
                item.href ? 'hover:bg-cyan-500/10' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate text-xs font-semibold text-cyan-50">{item.title}</span>
                  </div>
                  <p className="mt-1 truncate text-[10px] text-slate-400">{item.detail}</p>
                </div>
                <div className="shrink-0 text-right text-[9px] tabular-nums text-slate-500">
                  <div>{item.type.toUpperCase()}</div>
                  <div>{formatRelativeTime(item.at)}</div>
                  {item.meta && <div className="text-cyan-400/80">{item.meta}</div>}
                </div>
              </div>
            </a>
          ))
        )}
      </div>
    </section>
  );
}
