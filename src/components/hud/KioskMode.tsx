'use client';

import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, MonitorPlay, MousePointer2 } from 'lucide-react';
import type { HudViewMode } from '@/lib/jarvis/local-commands';

const KIOSK_VIEWS: HudViewMode[] = ['dashboard', 'map3d', 'deployments', 'timeline'];
const DEFAULT_INTERVAL_SEC = 20;
const IDLE_CURSOR_MS = 4000;

interface KioskModeProps {
  active: boolean;
  onActiveChange: (active: boolean) => void;
  viewMode: HudViewMode;
  onChangeView: (mode: HudViewMode) => void;
  intervalSec?: number;
  largeType: boolean;
  onLargeTypeChange: (next: boolean) => void;
}

export function useKioskMode({
  active,
  onActiveChange,
  viewMode,
  onChangeView,
  intervalSec = DEFAULT_INTERVAL_SEC,
  largeType,
  onLargeTypeChange,
}: KioskModeProps) {
  const [secondsLeft, setSecondsLeft] = useState(intervalSec);
  const [cursorHidden, setCursorHidden] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  // Auto-rotate views
  useEffect(() => {
    if (!active) {
      setSecondsLeft(intervalSec);
      return;
    }
    setSecondsLeft(intervalSec);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          const idx = KIOSK_VIEWS.indexOf(viewMode);
          const next = KIOSK_VIEWS[(idx >= 0 ? idx + 1 : 0) % KIOSK_VIEWS.length];
          onChangeView(next);
          return intervalSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, intervalSec, onChangeView, viewMode]);

  // Screen Wake Lock
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }
    let cancelled = false;
    async function requestLock() {
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener('release', () => {
          wakeLockRef.current = null;
        });
      } catch {
        // Wake Lock may fail without transient user activation / permissions
      }
    }
    void requestLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) void requestLock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void wakeLockRef.current?.release();
      wakeLockRef.current = null;
    };
  }, [active]);

  // Hide cursor when idle
  useEffect(() => {
    if (!active) {
      setCursorHidden(false);
      return;
    }
    const bump = () => {
      setCursorHidden(false);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => setCursorHidden(true), IDLE_CURSOR_MS);
    };
    bump();
    window.addEventListener('mousemove', bump);
    window.addEventListener('mousedown', bump);
    window.addEventListener('keydown', bump);
    return () => {
      window.removeEventListener('mousemove', bump);
      window.removeEventListener('mousedown', bump);
      window.removeEventListener('keydown', bump);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [active]);

  useEffect(() => {
    document.documentElement.classList.toggle('hud-kiosk-cursor-hidden', active && cursorHidden);
    document.documentElement.classList.toggle('hud-kiosk-large-type', active && largeType);
    return () => {
      document.documentElement.classList.remove('hud-kiosk-cursor-hidden', 'hud-kiosk-large-type');
    };
  }, [active, cursorHidden, largeType]);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }

  return {
    secondsLeft,
    cursorHidden,
    toggleFullscreen,
    controls: active ? (
      <div className="pointer-events-none absolute bottom-24 left-1/2 z-40 -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-sm border border-cyan-400/40 bg-[#020914]/92 px-3 py-2 font-hud-mono text-[10px] text-cyan-100 shadow-[0_0_20px_rgba(0,229,255,0.2)]">
          <MonitorPlay className="h-3.5 w-3.5 text-cyan-300" />
          <span className="tracking-wider uppercase">Kiosk · next in {secondsLeft}s</span>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="cursor-pointer rounded-sm border border-cyan-500/35 px-2 py-1 hover:bg-cyan-500/15"
            title="Toggle fullscreen"
          >
            {typeof document !== 'undefined' && document.fullscreenElement ? (
              <Minimize2 className="h-3 w-3" />
            ) : (
              <Maximize2 className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onLargeTypeChange(!largeType)}
            className="cursor-pointer rounded-sm border border-cyan-500/35 px-2 py-1 hover:bg-cyan-500/15"
            title="Larger type"
          >
            Aa
          </button>
          <button
            type="button"
            onClick={() => onActiveChange(false)}
            className="cursor-pointer rounded-sm border border-cyan-500/35 px-2 py-1 hover:bg-cyan-500/15"
          >
            Exit
          </button>
          {cursorHidden && <MousePointer2 className="h-3 w-3 text-cyan-500/70" />}
        </div>
      </div>
    ) : null,
  };
}
