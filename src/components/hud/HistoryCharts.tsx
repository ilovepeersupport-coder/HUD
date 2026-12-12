'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, LineChart } from 'lucide-react';
import type { HistoryPoint, HistoryResponse } from '@/lib/hud/types';

function MiniChart({
  points,
  color = '#22d3ee',
}: {
  points: HistoryPoint[];
  color?: string;
}) {
  const path = useMemo(() => {
    if (points.length === 0) return '';
    const values = points.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(1, max - min);
    const w = 120;
    const h = 36;
    return points
      .map((p, i) => {
        const x = (i / Math.max(points.length - 1, 1)) * w;
        const y = h - ((p.value - min) / span) * (h - 4) - 2;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points]);

  if (points.length < 2) {
    return (
      <div className="flex h-9 items-center text-[9px] text-slate-500">Awaiting samples…</div>
    );
  }

  return (
    <svg viewBox="0 0 120 36" className="h-9 w-full" preserveAspectRatio="none">
      <path d={path} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

export function HistoryCharts({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<HistoryResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/history', { cache: 'no-store' });
        if (!res.ok) return;
        const payload = (await res.json()) as HistoryResponse;
        if (!cancelled) setData(payload);
      } catch {
        // keep last
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const uptimeSeries = useMemo(() => Object.entries(data?.uptime ?? {}), [data]);

  return (
    <div className="hud-panel hud-corners flex min-h-0 flex-col overflow-hidden rounded-sm">
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <LineChart className="h-4 w-4 text-cyan-400" />
          <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
            HISTORY
          </h3>
        </div>
        <span className="font-hud-mono text-[9px] tracking-wider text-cyan-400/80 uppercase">
          {data?.storage === 'upstash' ? 'REDIS' : 'MEMORY'}
        </span>
      </div>
      <div className="hud-scroll flex-1 space-y-3 overflow-y-auto p-3 font-hud-mono">
        <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2">
          <div className="mb-1 flex items-center gap-1 text-[9px] tracking-wider text-cyan-500 uppercase">
            <Activity className="h-3 w-3" /> Vercel health
          </div>
          <MiniChart points={data?.vercel ?? []} color="#22d3ee" />
        </div>
        {uptimeSeries.length === 0 ? (
          <p className="text-[10px] text-slate-500">Uptime history populates after probes run.</p>
        ) : (
          uptimeSeries.map(([url, points]) => (
            <div
              key={url}
              className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-2"
            >
              <div className="mb-1 truncate text-[9px] tracking-wider text-cyan-500 uppercase">
                Latency · {url.replace(/^https?:\/\//, '')}
              </div>
              <MiniChart points={points} color="#34d399" />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
