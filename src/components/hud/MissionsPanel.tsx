'use client';

import { ExternalLink, Rocket } from 'lucide-react';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';
import { formatRelativeTime } from '@/lib/format';

function statusClass(status: string | null | undefined) {
  switch (status) {
    case 'done':
      return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300';
    case 'working':
      return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
    case 'failed':
      return 'border-red-500/50 bg-red-500/15 text-red-200';
    default:
      return 'border-cyan-400/40 bg-cyan-500/10 text-cyan-300';
  }
}

export function MissionsPanel({ missions }: { missions: JarvisCommandRecord[] }) {
  return (
    <div className="hud-panel hud-corners flex min-h-0 flex-col overflow-hidden rounded-sm">
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Rocket className="h-4 w-4 text-cyan-400" />
          <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
            JARVIS MISSIONS
          </h3>
        </div>
        <span className="font-hud-mono text-[10px] text-cyan-400/80">{missions.length}</span>
      </div>
      <div className="hud-scroll flex-1 space-y-2 overflow-y-auto p-3 font-hud-mono">
        {missions.length === 0 ? (
          <div className="flex items-center gap-3 p-1 text-xs text-slate-400">
            <Rocket size={20} className="shrink-0 text-cyan-400/60" />
            <span>Mission updates from your bot crew will appear here.</span>
          </div>
        ) : (
          missions.map((mission) => {
            const progress = typeof mission.progress === 'number' ? mission.progress : 0;
            return (
              <div
                key={mission.commandId}
                className="rounded-sm border border-cyan-500/20 bg-[#020a16]/85 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-cyan-50">
                      {mission.missionTitle || mission.command}
                    </p>
                    <p className="mt-0.5 text-[9px] text-slate-500">
                      {formatRelativeTime(mission.updatedAt)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] uppercase ${statusClass(
                      mission.missionStatus,
                    )}`}
                  >
                    {mission.missionStatus || 'queued'}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cyan-950/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[9px] text-slate-400">
                  <span>{progress}%</span>
                  {mission.link && (
                    <a
                      href={mission.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-100"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
