'use client';

import { useState, type FormEvent } from 'react';
import { Mic, Send, Sparkles } from 'lucide-react';

export function JarvisCommandBar() {
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  function showStubNotice(source: 'voice' | 'text') {
    setNotice(
      source === 'voice'
        ? 'JARVIS VOICE UPLINK IS STUBBED FOR MILESTONE 2 // HOTKEYS ACTIVE: [1] DASHBOARD · [2] 3D MAP · [R] SYNC · [B] BOOT'
        : 'JARVIS NATURAL-LANGUAGE COMMAND ENGINE IS STUBBED FOR MILESTONE 2 // LIVE GITHUB TELEMETRY IS OPERATIONAL ABOVE',
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    showStubNotice('text');
    setInput('');
  }

  return (
    <footer className="hud-panel relative z-20 shrink-0 border-x-0 border-b-0 px-4 py-2.5">
      {notice && (
        <div className="mb-2 flex items-center justify-between rounded-sm border border-amber-400/35 bg-amber-950/30 px-3 py-1.5 font-hud-mono text-[10px] text-amber-200">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-3 cursor-pointer text-amber-300/80 hover:text-amber-100"
          >
            DISMISS
          </button>
        </div>
      )}

      <div className="flex items-center gap-3">
        {/* JARVIS Core Badge + Idle Waveform */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-500/10 shadow-[0_0_14px_rgba(0,229,255,0.22)]">
            <Sparkles className="h-4 w-4 text-cyan-300" />
          </div>
          <div className="hidden leading-tight sm:block">
            <div className="flex items-center gap-1.5">
              <span className="font-hud-display text-xs font-bold tracking-[0.2em] text-cyan-100">
                J.A.R.V.I.S.
              </span>
              <span className="font-hud-mono rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-300">
                M2 STUB
              </span>
            </div>
            <p className="font-hud-mono text-[9px] text-slate-400">VOICE + COMMAND INTERFACE</p>
          </div>

          {/* Subtle holographic audio waveform bars */}
          <div className="hidden h-5 items-center gap-0.5 px-1 md:flex" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((bar) => (
              <span
                key={bar}
                className="animate-hud-wave w-[2px] rounded-full bg-cyan-400/65"
                style={{
                  height: `${8 + ((bar * 5) % 12)}px`,
                  animationDelay: `${bar * 160}ms`,
                }}
              />
            ))}
          </div>
        </div>

        {/* Command Input Form (Stubbed) */}
        <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => showStubNotice('voice')}
            title="Voice activation (Milestone 2 stub)"
            className="font-hud-mono flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-500/35 bg-cyan-950/40 px-3 text-[11px] tracking-wider text-cyan-300 uppercase transition hover:border-cyan-300 hover:bg-cyan-500/15 hover:text-cyan-100"
          >
            <Mic className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">VOICE</span>
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='JARVIS // "Show Tabwyn EHR deploy status" — Voice & LLM command bar reserved for Milestone 2...'
            aria-label="JARVIS command bar (Milestone 2 stub)"
            className="font-hud-mono h-9 flex-1 rounded-sm border border-dashed border-cyan-500/35 bg-[#020914]/85 px-3.5 text-xs text-cyan-100 placeholder-cyan-700/90 outline-none transition focus:border-cyan-300/70"
          />

          <button
            type="submit"
            className="font-hud-mono flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/40 bg-cyan-500/10 px-3.5 text-[11px] tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/20"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">SEND</span>
          </button>
        </form>

        {/* Active M1 shortcut hints */}
        <div className="hidden items-center gap-2 font-hud-mono text-[10px] text-slate-500 2xl:flex">
          <span>[1] DASH</span>
          <span>[2] 3D MAP</span>
          <span>[R] SYNC</span>
          <span>[B] BOOT</span>
        </div>
      </div>
    </footer>
  );
}
