'use client';

import {
  Box,
  LayoutDashboard,
  LockKeyhole,
  Power,
  Radio,
  RefreshCw,
  Rocket,
  Settings,
  Wifi,
} from 'lucide-react';
import { formatSyncClock } from '@/lib/format';
import type { RateLimitInfo } from '@/lib/github/types';
import type { HudViewMode } from '@/lib/jarvis/local-commands';
import { AlertsChip } from './AlertsSystem';
import { HudBrand } from './HudBrand';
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
  alertCount: number;
  onOpenAlerts: () => void;
  onManualSync: () => void;
  onReplayBoot: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  kioskActive: boolean;
}

const views = [
  { mode: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { mode: 'map3d', label: '3D Map', Icon: Box },
  { mode: 'deployments', label: 'Deploys', Icon: Rocket },
  { mode: 'timeline', label: 'Timeline', Icon: Radio },
] as const;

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
  alertCount,
  onOpenAlerts,
  onManualSync,
  onReplayBoot,
  onLogout,
  onOpenSettings,
  kioskActive,
}: TopHeaderProps) {
  const syncTime = formatSyncClock(syncedAt);
  const quotaLow = (rateLimit?.remaining ?? Infinity) <= 10;
  const github = authMode === 'authenticated' ? 'Token' : 'Public';

  return (
    <header className="hud-mast">
      <div className="flex items-center gap-4">
        <HudBrand />
        <div className="hidden border-l border-slate-700 pl-4 xl:block">
          <div className="text-sm font-semibold">{operatorName}</div>
          <div className="font-hud-mono text-[10px] text-slate-400">@{operatorUsername}</div>
        </div>
        {kioskActive && <span className="font-hud-mono text-xs text-amber-300">KIOSK</span>}
      </div>

      <nav aria-label="HUD View Mode">
        {views.map(({ mode, label, Icon }, index) => (
          <button
            key={mode}
            type="button"
            aria-current={viewMode === mode ? 'page' : undefined}
            title={`${label} (${index + 1})`}
            onClick={() => onChangeView(mode)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </nav>

      <div className="hud-tools font-hud-mono">
        {rateLimit?.limit != null && (
          <span
            className={`hidden items-center gap-2 text-[11px] min-[1500px]:flex ${quotaLow ? 'text-red-300' : 'text-slate-400'}`}
            title={`GitHub API quota resets at ${formatSyncClock(rateLimit.resetAt)}`}
          >
            <Wifi size={14} /> {github} API {rateLimit.remaining ?? '?'}/{rateLimit.limit}
          </span>
        )}
        <button
          type="button"
          className="hud-tool"
          onClick={onManualSync}
          disabled={syncing}
          title={`Sync (R) · ${github} GitHub API · Last sync: ${syncTime} · Next: ${secondsToNextSync}s`}
          aria-label="Sync telemetry"
        >
          <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
          <span className="hidden text-[11px] lg:block">{syncing ? 'Syncing…' : syncTime}</span>
          <span className="hidden text-[10px] text-slate-400 2xl:block">{secondsToNextSync}s</span>
        </button>
        <AlertsChip count={alertCount} onClick={onOpenAlerts} />
        <SfxControls compact />
        <button
          type="button"
          onClick={onReplayBoot}
          title="Replay boot sequence (B)"
          className="hud-tool"
          aria-label="Replay boot sequence"
        >
          <Power size={16} />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="hud-tool"
          title="Open settings"
          aria-label="Open settings"
        >
          <Settings size={17} />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="hud-tool"
          title="Lock HUD and sign out"
          aria-label="Lock HUD and sign out"
        >
          <LockKeyhole size={16} />
          <span className="hidden text-[11px] uppercase xl:block">Lock</span>
        </button>
      </div>
    </header>
  );
}
