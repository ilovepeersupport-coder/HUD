'use client';

import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  getSfxVolume,
  installSfxGestureUnlock,
  isSfxEnabled,
  loadSfxPrefs,
  playSfx,
  setReducedMotionQuiet,
  setSfxEnabled,
  setSfxVolume,
  unlockSfx,
} from '@/lib/sfx';
import { HudButton } from './HudButton';

interface SfxControlsProps {
  compact?: boolean;
}

export function SfxControls({ compact = false }: SfxControlsProps) {
  const [enabled, setEnabled] = useState(true);
  const [volume, setVolume] = useState(0.45);

  useEffect(() => {
    const prefs = loadSfxPrefs();
    setEnabled(prefs.enabled);
    setVolume(prefs.volume);
    const teardown = installSfxGestureUnlock();
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotionQuiet(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);
    return () => {
      teardown();
      mq.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key.toLowerCase() !== 'm' || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      event.preventDefault();
      unlockSfx();
      const next = !isSfxEnabled();
      setSfxEnabled(next);
      setEnabled(next);
      if (next) playSfx('click');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className={`font-hud-mono flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-1 text-[9px] ${
        enabled
          ? 'border-cyan-500/30 bg-cyan-950/40 text-cyan-200'
          : 'border-slate-600/40 bg-slate-900/40 text-slate-400'
      }`}
      title="UI sound effects (M to toggle)"
    >
      <HudButton
        type="button"
        sfxClick={false}
        onClick={() => {
          unlockSfx();
          const next = !enabled;
          setSfxEnabled(next);
          setEnabled(next);
          if (next) playSfx('click');
        }}
        className="cursor-pointer text-inherit"
        aria-label={enabled ? 'Mute UI sounds' : 'Enable UI sounds'}
      >
        {enabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
      </HudButton>
      {!compact && <span className="hidden tracking-wider uppercase xl:inline">SFX</span>}
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        disabled={!enabled}
        onPointerDown={() => unlockSfx()}
        onChange={(e) => {
          const next = Number(e.target.value);
          setVolume(next);
          setSfxVolume(next);
          if (getSfxVolume() > 0 && isSfxEnabled()) playSfx('hover');
        }}
        className={`h-1 cursor-pointer accent-cyan-400 disabled:opacity-40 ${compact ? 'hidden w-10 md:block' : 'w-14'}`}
        aria-label="SFX volume"
      />
      <kbd className="hidden rounded border border-cyan-500/25 px-1 text-[9px] text-cyan-500/80 min-[1600px]:inline">
        M
      </kbd>
    </div>
  );
}
