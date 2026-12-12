'use client';

import {
  Box,
  LayoutDashboard,
  LogOut,
  Power,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { formatSyncClock } from '@/lib/format';
import type { RateLimitInfo } from '@/lib/github/types';

export type HudViewMode = 'dashboard' | 'map3d';

interface TopHeaderProps {
  viewMode: HudViewMode;
  onChangeView: (mode: HudViewMode) => void;
  operatorName: string;
  operatorUsername: string;
  authMode: 'authenticated' | 'public_fallback';
  rateLimit: RateLimitInfo | null;
  syncedAt: string | null;
  syncing: boolean;
  secondsToNextSync: number;
  onManualSync: () => void;
  onReplayBoot: () => void;
  onLogout: () => void;
}

export function TopHeader({
  viewMode,
  onChangeView,
  operatorName,
  operatorUsername,
  authMode,
  rateLimit,
  syncedAt,
  syncing,
  secondsToNextSync,
  onManualSync,
  onReplayBoot,
  onLogout,
}: TopHeaderProps) {
  const remaining = rateLimit?.remaining;
  const limit = rateLimit?.limit;
  const lowQuota = remaining !== null && remaining !== undefined && remaining <= 10;

  return (
    <header className="hud-panel relative z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-x-0 border-t-0 px-4">
      {/* Left: Brand & Operator Identity */}
      <div className="flex items-center gap-3.5">
        <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-cyan-400/60 bg-cyan-500/10 shadow-[0_0_18px_rgba(0,229,255,0.3)]">
          <svg viewBox="0 0 36 36" className="h-8 w-8">
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="rgba(0, 229, 255, 0.75)"
              strokeWidth="1.2"
              strokeDasharray="6 4"
              className="origin-center animate-hud-spin-slow"
            />
            <circle
              cx="18"
              cy="18"
              r="7"
              fill="rgba(0, 229, 255, 0.25)"
              stroke="#00e5ff"
              strokeWidth="1.5"
            />
            <circle cx="18" cy="18" r="2.5" fill="#dff6ff" />
          </svg>
        </div>

        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="font-hud-display text-sm font-bold tracking-[0.2em] text-cyan-100 hud-glow-cyan">
              HUD
            </span>
            <span className="font-hud-mono rounded-sm border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] tracking-widest text-cyan-300">
              MK-I
            </span>
            <span className="hidden font-hud-mono text-[10px] tracking-[0.18em] text-cyan-400/75 uppercase xl:inline">
              TABLETRX LABS · TABWYN COMMAND
            </span>
          </div>
          <div className="font-hud-mono mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
            <span className="text-cyan-200/90">{operatorName}</span>
            <span className="text-cyan-600">/</span>
            <span className="text-cyan-400/80">@{operatorUsername}</span>
          </div>
        </div>
      </div>

      {/* Center: Primary Mode Switcher */}
      <nav aria-label="HUD View Mode" className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChangeView('dashboard')}
          className={`font-hud-mono flex cursor-pointer items-center gap-2 rounded-sm border px-3.5 py-1.5 text-xs tracking-[0.14em] uppercase transition ${
            viewMode === 'dashboard'
              ? 'border-cyan-300/80 bg-cyan-500/20 text-cyan-50 shadow-[0_0_20px_rgba(0,229,255,0.28)]'
              : 'border-cyan-500/25 bg-cyan-950/30 text-cyan-300/75 hover:border-cyan-400/50 hover:text-cyan-100'
          }`}
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          <span>Command Dashboard</span>
          <kbd className="hidden rounded border border-cyan-400/30 px-1 text-[9px] text-cyan-300/80 lg:inline">
            1
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => onChangeView('map3d')}
          className={`font-hud-mono flex cursor-pointer items-center gap-2 rounded-sm border px-3.5 py-1.5 text-xs tracking-[0.14em] uppercase transition ${
            viewMode === 'map3d'
              ? 'border-cyan-300/80 bg-cyan-500/20 text-cyan-50 shadow-[0_0_20px_rgba(0,229,255,0.28)]'
              : 'border-cyan-500/25 bg-cyan-950/30 text-cyan-300/75 hover:border-cyan-400/50 hover:text-cyan-100'
          }`}
        >
          <Box className="h-3.5 w-3.5" />
          <span>3D Project Map</span>
          <kbd className="hidden rounded border border-cyan-400/30 px-1 text-[9px] text-cyan-300/80 lg:inline">
            2
          </kbd>
        </button>
      </nav>

      {/* Right: Telemetry, Sync & Controls */}
      <div className="flex items-center gap-2.5 font-hud-mono text-[11px]">
        {/* Token / Public Fallback Badge */}
        <div
          className={`hidden items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[10px] tracking-wider uppercase lg:flex ${
            authMode === 'authenticated'
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
          }`}
          title={
            authMode === 'authenticated'
              ? 'Server-side GITHUB_TOKEN active (private + public repos)'
              : 'No GITHUB_TOKEN set — showing public repos of ilovepeersupport-coder'
          }
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{authMode === 'authenticated' ? 'TOKEN LIVE' : 'PUBLIC API'}</span>
        </div>

        {/* GitHub API Quota */}
        {limit !== null && limit !== undefined && (
          <div
            className={`hidden items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[10px] xl:flex ${
              lowQuota
                ? 'border-red-400/50 bg-red-500/15 text-red-200'
                : 'border-cyan-500/25 bg-cyan-950/40 text-cyan-200/90'
            }`}
            title={
              rateLimit?.resetAt
                ? `GitHub API quota resets at ${formatSyncClock(rateLimit.resetAt)}`
                : 'GitHub API rate limit'
            }
          >
            <Wifi className="h-3 w-3 text-cyan-400" />
            <span>
              API {remaining ?? '?'}/{limit}
            </span>
          </div>
        )}

        {/* Last Synced + Auto-Refresh Countdown */}
        <div className="flex items-center gap-2 rounded-sm border border-cyan-500/25 bg-[#020a15]/80 px-2.5 py-1 text-[10px]">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#00e5ff]" />
          <span className="text-slate-400">SYNCED</span>
          <span className="text-cyan-100">{formatSyncClock(syncedAt)}</span>
          <span className="hidden text-cyan-500/75 sm:inline">· {secondsToNextSync}s</span>
        </div>

        <button
          type="button"
          onClick={onManualSync}
          disabled={syncing}
          title="Force refresh live GitHub telemetry (R)"
          className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-1.5 text-[10px] tracking-wider text-cyan-100 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/20 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">SYNC</span>
        </button>

        <button
          type="button"
          onClick={onReplayBoot}
          title="Replay HUD boot sequence (B)"
          className="flex cursor-pointer items-center justify-center rounded-sm border border-cyan-500/25 bg-cyan-950/30 p-1.5 text-cyan-300/80 transition hover:border-cyan-400/60 hover:text-cyan-100"
          aria-label="Replay boot sequence"
        >
          <Power className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onLogout}
          title="Lock HUD & sign out"
          className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-red-400/35 bg-red-950/25 px-2.5 py-1.5 text-[10px] tracking-wider text-red-200 uppercase transition hover:border-red-400/70 hover:bg-red-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden md:inline">LOCK</span>
        </button>
      </div>
    </header>
  );
}
