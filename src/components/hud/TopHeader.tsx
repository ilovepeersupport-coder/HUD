'use client';

import {
  Activity,
  Box,
  Cloud,
  Database,
  LayoutDashboard,
  LogOut,
  Power,
  Radio,
  RefreshCw,
  Rocket,
  Settings,
  ShieldCheck,
  Triangle,
  Wifi,
} from 'lucide-react';
import { formatSyncClock } from '@/lib/format';
import type { DeployProviderHealth } from '@/lib/deployments/types';
import type { RateLimitInfo } from '@/lib/github/types';
import type { HudViewMode } from '@/lib/jarvis/local-commands';
import type { DeployHealthSummary } from './DeploymentsPanel';
import { AlertsChip } from './AlertsSystem';
import { SfxControls } from './SfxControls';

export type { HudViewMode };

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
  deployHealth: DeployHealthSummary;
  storageMode: 'upstash' | 'ephemeral';
  alertCount: number;
  onOpenAlerts: () => void;
  onManualSync: () => void;
  onReplayBoot: () => void;
  onLogout: () => void;
  onOpenSettings?: () => void;
  kioskActive?: boolean;
}

function vercelChip(health: DeployProviderHealth) {
  switch (health) {
    case 'ok':
      return {
        label: 'V READY',
        className: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
        title: 'Vercel production deployments READY',
      };
    case 'building':
      return {
        label: 'V BUILD',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
        title: 'Vercel production deployment currently building',
      };
    case 'degraded':
      return {
        label: 'V DEGR',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
        title: 'Vercel fleet degraded',
      };
    case 'error':
      return {
        label: 'V ERR',
        className: 'border-red-500/50 bg-red-500/15 text-red-200',
        title: 'Vercel production deployment ERROR',
      };
    default:
      return {
        label: 'V —',
        className: 'border-cyan-500/25 bg-cyan-950/40 text-cyan-400/80',
        title: 'VERCEL_TOKEN not configured',
      };
  }
}

function cloudflareChip(health: DeployProviderHealth) {
  switch (health) {
    case 'ok':
      return {
        label: 'CF OK',
        className: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
        title: 'Cloudflare zones / Workers / Pages healthy',
      };
    case 'building':
      return {
        label: 'CF BUILD',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
        title: 'Cloudflare Pages deployment in progress',
      };
    case 'degraded':
      return {
        label: 'CF DEGR',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
        title: 'Cloudflare partial permissions or inactive zone',
      };
    case 'error':
      return {
        label: 'CF ERR',
        className: 'border-red-500/50 bg-red-500/15 text-red-200',
        title: 'Cloudflare API fault',
      };
    default:
      return {
        label: 'CF —',
        className: 'border-cyan-500/25 bg-cyan-950/40 text-cyan-400/80',
        title: 'CF_API_TOKEN not configured',
      };
  }
}

function uptimeChip(health: DeployHealthSummary['uptime']) {
  switch (health) {
    case 'up':
      return {
        label: 'UP',
        className: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300',
        title: 'Tabwyn uptime probes all UP',
      };
    case 'degraded':
      return {
        label: 'DEG',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
        title: 'Tabwyn uptime degraded (slow or 4xx)',
      };
    case 'down':
      return {
        label: 'DOWN',
        className: 'border-red-500/50 bg-red-500/15 text-red-200',
        title: 'One or more Tabwyn uptime probes DOWN',
      };
    default:
      return {
        label: '…',
        className: 'border-cyan-500/25 bg-cyan-950/40 text-cyan-400/80',
        title: 'Tabwyn uptime awaiting first probe',
      };
  }
}

const VIEW_BUTTONS: Array<{ mode: HudViewMode; label: string; short: string; key: string; Icon: typeof LayoutDashboard }> = [
  { mode: 'dashboard', label: 'Dashboard', short: 'Dash', key: '1', Icon: LayoutDashboard },
  { mode: 'map3d', label: '3D Map', short: '3D', key: '2', Icon: Box },
  { mode: 'deployments', label: 'Deploys', short: 'Dep', key: '3', Icon: Rocket },
  { mode: 'timeline', label: 'Timeline', short: 'Time', key: '4', Icon: Radio },
];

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
  deployHealth,
  storageMode,
  alertCount,
  onOpenAlerts,
  onManualSync,
  onReplayBoot,
  onLogout,
  onOpenSettings,
  kioskActive = false,
}: TopHeaderProps) {
  const remaining = rateLimit?.remaining;
  const limit = rateLimit?.limit;
  const lowQuota = remaining !== null && remaining !== undefined && remaining <= 10;

  const vercel = vercelChip(deployHealth.vercel);
  const cloudflare = cloudflareChip(deployHealth.cloudflare);
  const uptime = uptimeChip(deployHealth.uptime);
  const storeLabel = storageMode === 'upstash' ? 'REDIS' : 'MEMORY';

  return (
    <header className="hud-panel relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-x-0 border-t-0 px-4">
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cyan-400/60 bg-cyan-500/10 shadow-[0_0_18px_rgba(0,229,255,0.3)]">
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

        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-2">
            <span className="font-hud-display text-sm font-bold tracking-[0.2em] text-cyan-100 hud-glow-cyan">
              HUD
            </span>
            <span className="font-hud-mono shrink-0 whitespace-nowrap rounded-sm border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] tracking-widest text-cyan-300">
              MK-IV
            </span>
            {kioskActive && (
              <span className="font-hud-mono shrink-0 whitespace-nowrap rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-200">
                KIOSK
              </span>
            )}
            <span className="hidden font-hud-mono whitespace-nowrap text-[10px] tracking-[0.14em] text-cyan-400/75 uppercase min-[1600px]:inline">
              TABLETRX · TABWYN
            </span>
          </div>
          <div className="font-hud-mono mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
            <span className="truncate text-cyan-200/90">{operatorName}</span>
            <span className="text-cyan-600">/</span>
            <span className="truncate text-cyan-400/80">@{operatorUsername}</span>
          </div>
        </div>
      </div>

      <nav aria-label="HUD View Mode" className="flex shrink-0 items-center gap-1.5">
        {VIEW_BUTTONS.map(({ mode, label, short, key, Icon }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onChangeView(mode)}
            className={`font-hud-mono flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[11px] tracking-[0.12em] uppercase transition ${
              viewMode === mode
                ? 'border-cyan-300/80 bg-cyan-500/20 text-cyan-50 shadow-[0_0_20px_rgba(0,229,255,0.28)]'
                : 'border-cyan-500/25 bg-cyan-950/30 text-cyan-300/75 hover:border-cyan-400/50 hover:text-cyan-100'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">{label}</span>
            <span className="xl:hidden">{short}</span>
            <kbd className="hidden rounded border border-cyan-400/30 px-1 text-[9px] text-cyan-300/80 2xl:inline">
              {key}
            </kbd>
          </button>
        ))}
      </nav>

      <div className="flex shrink-0 items-center gap-1.5 font-hud-mono text-[11px]">
        <div
          className={`hidden items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-1 text-[9px] tracking-wider uppercase xl:flex ${
            storageMode === 'upstash'
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
          }`}
          title={
            storageMode === 'upstash'
              ? 'Durable Upstash Redis (KV_REST_API_* / hud-redis)'
              : 'In-memory fallback — set KV_REST_API_URL + KV_REST_API_TOKEN for Redis'
          }
        >
          <Database className="h-3 w-3 shrink-0" />
          <span>{storeLabel}</span>
        </div>

        <div
          className={`hidden items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-1 text-[9px] tracking-wider uppercase min-[1700px]:flex ${
            authMode === 'authenticated'
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          <ShieldCheck className="h-3 w-3 shrink-0" />
          <span>{authMode === 'authenticated' ? 'TOKEN' : 'PUBLIC'}</span>
        </div>

        <div
          className={`hidden items-center gap-1 rounded-sm border px-2 py-1 text-[10px] tracking-wider uppercase 2xl:flex ${vercel.className}`}
          title={vercel.title}
        >
          <Triangle className="h-3 w-3 fill-current/20" />
          <span>{vercel.label}</span>
        </div>
        <div
          className={`hidden items-center gap-1 rounded-sm border px-2 py-1 text-[10px] tracking-wider uppercase 2xl:flex ${cloudflare.className}`}
          title={cloudflare.title}
        >
          <Cloud className="h-3 w-3" />
          <span>{cloudflare.label}</span>
        </div>
        <div
          className={`hidden items-center gap-1 rounded-sm border px-2 py-1 text-[10px] tracking-wider uppercase xl:flex ${uptime.className}`}
          title={uptime.title}
        >
          <Activity className="h-3 w-3" />
          <span>{uptime.label}</span>
        </div>

        <AlertsChip count={alertCount} onClick={onOpenAlerts} />

        <SfxControls compact />

        {limit !== null && limit !== undefined && (
          <div
            className={`hidden items-center gap-1.5 rounded-sm border px-2 py-1 text-[10px] 2xl:flex ${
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
          title="Force refresh live GitHub + deploy telemetry (R)"
          aria-label="Sync telemetry"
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

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            title="Open settings"
            className="flex cursor-pointer items-center justify-center rounded-sm border border-cyan-500/25 bg-cyan-950/30 p-1.5 text-cyan-300/80 transition hover:border-cyan-400/60 hover:text-cyan-100"
            aria-label="Open settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          title="Lock HUD & sign out"
          aria-label="Lock HUD and sign out"
          className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-red-400/35 bg-red-950/25 px-2.5 py-1.5 text-[10px] tracking-wider text-red-200 uppercase transition hover:border-red-400/70 hover:bg-red-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden md:inline">LOCK</span>
        </button>
      </div>
    </header>
  );
}
