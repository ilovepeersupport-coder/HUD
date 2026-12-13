'use client';

import { useEffect, useRef, useState } from 'react';
import { ALLOWED_GITHUB_USERNAME, OPERATOR_DISPLAY_NAME } from '@/lib/auth/types';
import { playSfx, unlockSfx } from '@/lib/sfx';

interface BootSequenceProps {
  onComplete: () => void;
  reducedMotion: boolean;
}

const BOOT_STEPS = [
  { at: 0, code: 'SYS-01', text: 'J.A.R.V.I.S. CORE V4.2 // TABLETRX LABS' },
  { at: 18, code: 'SEC-02', text: `OPERATOR VERIFIED: ${OPERATOR_DISPLAY_NAME.toUpperCase()} (@${ALLOWED_GITHUB_USERNAME})` },
  { at: 36, code: 'NET-03', text: 'LOADING REPOSITORY FLEET' },
  { at: 58, code: 'GFX-04', text: 'MAPPING PROJECT CONSTELLATION' },
  { at: 78, code: 'OPS-05', text: 'PREPARING DEPLOYMENT TELEMETRY' },
  { at: 94, code: 'HUD-06', text: `WELCOME BACK, ${OPERATOR_DISPLAY_NAME.split(' ')[0].toUpperCase()}` },
];

export function BootSequence({ onComplete, reducedMotion }: BootSequenceProps) {
  const [progress, setProgress] = useState(reducedMotion ? 100 : 0);
  const whooshPlayed = useRef(false);
  const powerPlayed = useRef(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        unlockSfx();
        onComplete();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onComplete]);

  useEffect(() => {
    const durationMs = reducedMotion ? 600 : 2600;
    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);
      if (!whooshPlayed.current && pct >= 8) {
        whooshPlayed.current = true;
        playSfx('bootWhoosh');
      }
      if (!powerPlayed.current && pct >= 55) {
        powerPlayed.current = true;
        playSfx('bootPower');
      }
      if (elapsed >= durationMs) {
        onComplete();
        return;
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [onComplete, reducedMotion]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#02060d] hud-grid-bg px-6"
      role="dialog"
      aria-modal="true"
      aria-label="HUD Boot Sequence"
    >
      {/* Subtle radial glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(0, 229, 255, 0.16) 0%, rgba(14, 165, 233, 0.05) 38%, transparent 70%)',
        }}
      />

      {/* Corner frame markers */}
      <div className="pointer-events-none absolute top-6 left-6 h-12 w-12 border-t-2 border-l-2 border-cyan-400/60" />
      <div className="pointer-events-none absolute top-6 right-6 h-12 w-12 border-t-2 border-r-2 border-cyan-400/60" />
      <div className="pointer-events-none absolute bottom-6 left-6 h-12 w-12 border-b-2 border-l-2 border-cyan-400/60" />
      <div className="pointer-events-none absolute right-6 bottom-6 h-12 w-12 border-r-2 border-b-2 border-cyan-400/60" />

      {/* Top corner telemetry */}
      <div className="pointer-events-none absolute top-8 left-10 hidden font-hud-mono text-[11px] tracking-[0.22em] text-cyan-400/80 uppercase sm:block">
        TABLETRX LABS // HUD MK-IV
      </div>
      <div className="pointer-events-none absolute top-8 right-10 font-hud-mono text-[11px] tracking-[0.22em] text-cyan-400/80 uppercase">
        INIT SEQ · {String(progress).padStart(3, '0')}%
      </div>

      {/* Central Arc Reactor Reticle */}
      <div className="relative flex flex-col items-center">
        <div className="relative flex size-[min(32dvh,280px)] items-center justify-center bg-[url(/orbit.webp)] bg-[length:120%] bg-center bg-no-repeat">
          <svg viewBox="0 0 260 260" className="h-full w-full">
            {/* Outer segmented ring */}
            <circle
              cx="130"
              cy="130"
              r="118"
              fill="none"
              stroke="rgba(0, 229, 255, 0.35)"
              strokeWidth="1.5"
              strokeDasharray="16 8 4 8"
              className="origin-center animate-hud-spin-slow"
            />
            {/* Secondary arc ring */}
            <circle
              cx="130"
              cy="130"
              r="98"
              fill="none"
              stroke="rgba(56, 189, 248, 0.55)"
              strokeWidth="2.5"
              strokeDasharray="68 24 24 24"
              className="origin-center animate-hud-spin-reverse"
            />
            {/* Progress arc */}
            <circle
              cx="130"
              cy="130"
              r="78"
              fill="none"
              stroke="rgba(0, 229, 255, 0.14)"
              strokeWidth="5"
            />
            <circle
              cx="130"
              cy="130"
              r="78"
              fill="none"
              stroke="#00e5ff"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 78}
              strokeDashoffset={2 * Math.PI * 78 * (1 - progress / 100)}
              transform="rotate(-90 130 130)"
              style={{ filter: 'drop-shadow(0 0 8px rgba(0, 229, 255, 0.85))' }}
            />
            {/* Inner core ring */}
            <circle
              cx="130"
              cy="130"
              r="52"
              fill="rgba(0, 229, 255, 0.06)"
              stroke="rgba(0, 229, 255, 0.7)"
              strokeWidth="1.5"
            />
            {/* Crosshair ticks */}
            <line x1="130" y1="8" x2="130" y2="28" stroke="#00e5ff" strokeWidth="1.5" />
            <line x1="130" y1="232" x2="130" y2="252" stroke="#00e5ff" strokeWidth="1.5" />
            <line x1="8" y1="130" x2="28" y2="130" stroke="#00e5ff" strokeWidth="1.5" />
            <line x1="232" y1="130" x2="252" y2="130" stroke="#00e5ff" strokeWidth="1.5" />
          </svg>

          <div className="absolute inset-[23%] flex flex-col items-center justify-center rounded-full bg-[#020812]/85 text-center">
            <span className="font-hud-display text-3xl font-bold tracking-[0.22em] text-cyan-100 hud-glow-cyan">
              HUD
            </span>
            <span className="font-hud-mono mt-1 text-xs tracking-[0.25em] text-cyan-300">
              {progress}%
            </span>
          </div>
        </div>

        {/* Title & progress bar */}
        <div className="mt-6 w-full max-w-2xl">
          <div className="mb-2 flex items-center justify-between font-hud-mono text-[11px] tracking-[0.2em] text-cyan-300/90 uppercase">
            <span>INITIALIZING COMMAND CENTER</span>
            <span className="hidden sm:block">TABWYN // TABLETRX LABS</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full border border-cyan-400/35 bg-cyan-950/60">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-cyan-300 to-cyan-100 shadow-[0_0_16px_#00e5ff]"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Live diagnostic log */}
          <div className="hud-panel mt-5 rounded-sm p-4 font-hud-mono text-xs max-[540px]:text-[10px] [@media(max-height:600px)]:hidden">
            <div className="space-y-2">
              {BOOT_STEPS.map((step) => {
                const visible = progress >= step.at;
                const done = progress >= Math.min(100, step.at + 16);
                return (
                  <div
                    key={step.code}
                    className={`flex items-center justify-between gap-4 transition-opacity duration-200 ${
                      visible ? 'opacity-100' : 'opacity-20'
                    }`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <span className="shrink-0 rounded-sm border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-300">
                        {step.code}
                      </span>
                      <span className="truncate text-cyan-100/95">{step.text}</span>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] tracking-widest uppercase ${
                        done
                          ? 'text-emerald-400'
                          : visible
                            ? 'text-cyan-300'
                            : 'text-slate-600'
                      }`}
                    >
                      {done ? '[ OK ]' : visible ? '[ INIT ]' : '[ WAIT ]'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-center">
            <button
              type="button"
              onClick={onComplete}
              className="font-hud-mono cursor-pointer rounded-sm border border-cyan-400/50 bg-cyan-500/10 px-5 py-2 text-xs tracking-[0.22em] text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/20 hover:shadow-[0_0_18px_rgba(0,229,255,0.3)]"
            >
              SKIP BOOT SEQUENCE // ESC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
