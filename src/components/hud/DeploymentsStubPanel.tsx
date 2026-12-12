'use client';

import { Activity, Box, Cloud, Globe2, Server, Triangle } from 'lucide-react';
import type { RepoSummary } from '@/lib/github/types';

interface DeploymentsStubPanelProps {
  repos: RepoSummary[];
  onOpen3DMap: () => void;
}

const TABWYN_PROBES = [
  { host: 'tabwyn.com', role: 'Public Site & Marketing', provider: 'Vercel' },
  { host: 'app.tabwyn.com', role: 'Behavioral Health EHR', provider: 'Vercel' },
  { host: 'api.tabwyn.com', role: 'Clinical Edge & Workers', provider: 'Cloudflare' },
];

export function DeploymentsStubPanel({ repos, onOpen3DMap }: DeploymentsStubPanelProps) {
  return (
    <aside className="hidden h-full w-[300px] shrink-0 flex-col gap-3 overflow-hidden xl:flex">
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

        {/* Stylized SVG holographic orbital radar preview */}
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
            {/* Core node */}
            <circle cx="130" cy="56" r="10" fill="rgba(0, 229, 255, 0.22)" stroke="#00e5ff" strokeWidth="1.5" />
            <circle cx="130" cy="56" r="3.5" fill="#dff6ff" />
            {/* Dynamic repo satellite blips */}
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
            {repos.length} NODES · WEBGL2
          </span>
        </div>
      </button>

      {/* STUBBED MILESTONE 2: DEPLOYMENTS & TABWYN HEALTH */}
      <div className="hud-panel hud-corners flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-cyan-400" />
            <h2 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
              DEPLOYMENTS
            </h2>
          </div>
          <span className="font-hud-mono rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] tracking-widest text-amber-300 uppercase">
            M2 STUB
          </span>
        </div>

        <div className="hud-scroll flex-1 space-y-3 overflow-y-auto p-3 font-hud-mono">
          {/* Vercel Slot */}
          <div className="rounded-sm border border-dashed border-cyan-500/30 bg-[#020a16]/75 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-cyan-100">
                <Triangle className="h-3.5 w-3.5 fill-cyan-300/25 text-cyan-300" />
                VERCEL
              </span>
              <span className="rounded-sm border border-cyan-500/30 bg-cyan-950/60 px-1.5 py-0.5 text-[9px] text-cyan-400">
                STANDBY
              </span>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
              Production deploys, preview URLs & build telemetry for Tabwyn + HUD.
            </p>
            <div className="mt-2 flex items-center justify-between border-t border-cyan-500/15 pt-2 text-[9px] text-cyan-500/80">
              <span>ENV: VERCEL_TOKEN</span>
              <span>MILESTONE 2</span>
            </div>
          </div>

          {/* Cloudflare Slot */}
          <div className="rounded-sm border border-dashed border-cyan-500/30 bg-[#020a16]/75 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-cyan-100">
                <Cloud className="h-3.5 w-3.5 text-sky-400" />
                CLOUDFLARE
              </span>
              <span className="rounded-sm border border-cyan-500/30 bg-cyan-950/60 px-1.5 py-0.5 text-[9px] text-cyan-400">
                STANDBY
              </span>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
              Workers edge health, DNS zones, WAF & D1 telemetry for TabletRx Labs.
            </p>
            <div className="mt-2 flex items-center justify-between border-t border-cyan-500/15 pt-2 text-[9px] text-cyan-500/80">
              <span>ENV: CF_API_TOKEN</span>
              <span>MILESTONE 2</span>
            </div>
          </div>

          {/* Tabwyn Site / EHR Uptime Slots */}
          <div className="rounded-sm border border-cyan-500/25 bg-[#030c1a]/80 p-3">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-cyan-200 uppercase">
                <Activity className="h-3.5 w-3.5 text-cyan-400" />
                TABWYN UPTIME
              </span>
              <span className="text-[9px] text-slate-500">UP / DOWN PROBES</span>
            </div>

            <div className="space-y-2">
              {TABWYN_PROBES.map((probe) => (
                <div
                  key={probe.host}
                  className="flex items-center justify-between gap-2 rounded-sm border border-cyan-500/15 bg-[#020812]/80 px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-cyan-100">
                      <Globe2 className="h-3 w-3 shrink-0 text-cyan-500/70" />
                      <span className="truncate">{probe.host}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[9px] text-slate-500">{probe.role}</p>
                  </div>
                  <span className="shrink-0 rounded-sm border border-slate-600/50 bg-slate-900/70 px-1.5 py-0.5 text-[9px] tracking-wider text-slate-400">
                    PENDING
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
