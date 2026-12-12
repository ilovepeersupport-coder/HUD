'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Settings, Volume2, VolumeX, Monitor, LayoutGrid, Mic, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  getSfxVolume,
  isSfxEnabled,
  loadSfxPrefs,
  setSfxEnabled,
  setSfxVolume,
} from '@/lib/sfx';
import type { LayoutPreset } from '@/lib/hud/layout';
import { LayoutPresetBar } from './ZoneRack';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  kioskActive: boolean;
  onToggleKiosk: () => void;
  layoutPreset: LayoutPreset;
  onLayoutPreset: (preset: LayoutPreset) => void;
}

export function SettingsPanel({
  open,
  onClose,
  muted,
  onMutedChange,
  kioskActive,
  onToggleKiosk,
  layoutPreset,
  onLayoutPreset,
}: SettingsPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useFocusTrap(open, panelRef, close);

  const [sfxOn, setSfxOn] = useState(true);
  const [volume, setVolume] = useState(0.45);

  useEffect(() => {
    if (!open) return;
    const prefs = loadSfxPrefs();
    setSfxOn(prefs.enabled);
    setVolume(prefs.volume);
  }, [open]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[58] flex items-start justify-end bg-black/45 p-4 backdrop-blur-sm sm:p-6">
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="HUD settings"
        className="hud-panel hud-corners flex max-h-[min(88vh,720px)] w-full max-w-md flex-col overflow-hidden rounded-sm"
      >
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-4 py-3">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-cyan-400" />
            <h2 className="font-hud-display text-xs font-bold tracking-[0.18em] text-cyan-50 uppercase">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close settings"
            className="cursor-pointer rounded-sm border border-cyan-500/30 p-1 text-cyan-300 hover:text-cyan-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="hud-scroll flex-1 space-y-5 overflow-y-auto p-4 font-hud-mono text-xs">
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-[10px] tracking-[0.16em] text-cyan-500 uppercase">
              <Volume2 className="h-3.5 w-3.5" />
              Sound
            </h3>
            <div className="space-y-3 rounded-sm border border-cyan-500/20 bg-[#020a15]/80 p-3">
              <label className="flex items-center justify-between gap-3">
                <span className="text-cyan-100">UI SFX</span>
                <button
                  type="button"
                  aria-pressed={sfxOn}
                  onClick={() => {
                    const next = !sfxOn;
                    setSfxOn(next);
                    setSfxEnabled(next);
                  }}
                  className={`cursor-pointer rounded-sm border px-2.5 py-1 text-[10px] tracking-wider uppercase ${
                    sfxOn
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                      : 'border-slate-600 text-slate-400'
                  }`}
                >
                  {sfxOn ? 'On' : 'Off'}
                </button>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-slate-400">Volume · {Math.round(volume * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  aria-label="SFX volume"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setVolume(next);
                    setSfxVolume(next);
                  }}
                  className="accent-cyan-400"
                />
              </label>
              <p className="text-[9px] text-slate-500">
                Current: {isSfxEnabled() ? 'enabled' : 'muted'} · {Math.round(getSfxVolume() * 100)}%
              </p>
            </div>
          </section>

          <section>
            <h3 className="mb-2 flex items-center gap-2 text-[10px] tracking-[0.16em] text-cyan-500 uppercase">
              <Mic className="h-3.5 w-3.5" />
              Voice
            </h3>
            <div className="rounded-sm border border-cyan-500/20 bg-[#020a15]/80 p-3">
              <label className="flex items-center justify-between gap-3">
                <span className="text-cyan-100">JARVIS speech replies</span>
                <button
                  type="button"
                  aria-pressed={!muted}
                  onClick={() => onMutedChange(!muted)}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[10px] tracking-wider uppercase ${
                    muted
                      ? 'border-slate-600 text-slate-400'
                      : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                  }`}
                >
                  {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  {muted ? 'Muted' : 'Live'}
                </button>
              </label>
            </div>
          </section>

          <section>
            <h3 className="mb-2 flex items-center gap-2 text-[10px] tracking-[0.16em] text-cyan-500 uppercase">
              <Monitor className="h-3.5 w-3.5" />
              Display
            </h3>
            <div className="space-y-3 rounded-sm border border-cyan-500/20 bg-[#020a15]/80 p-3">
              <label className="flex items-center justify-between gap-3">
                <span className="text-cyan-100">Kiosk / TV mode</span>
                <button
                  type="button"
                  aria-pressed={kioskActive}
                  onClick={onToggleKiosk}
                  className={`cursor-pointer rounded-sm border px-2.5 py-1 text-[10px] tracking-wider uppercase ${
                    kioskActive
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                      : 'border-slate-600 text-slate-400'
                  }`}
                >
                  {kioskActive ? 'Engaged' : 'Off'}
                </button>
              </label>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-slate-400">
                  <LayoutGrid className="h-3 w-3" />
                  Layout preset
                </p>
                <LayoutPresetBar preset={layoutPreset} onChange={onLayoutPreset} />
              </div>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[10px] tracking-[0.16em] text-cyan-500 uppercase">
              Diagnostics
            </h3>
            <a
              href="/status"
              className="inline-flex cursor-pointer rounded-sm border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-[10px] tracking-wider text-cyan-100 uppercase hover:border-cyan-300"
            >
              Open health self-check
            </a>
          </section>
        </div>
      </aside>
    </div>
  );
}
