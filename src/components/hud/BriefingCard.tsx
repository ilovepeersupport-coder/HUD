'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { BriefingResponse } from '@/lib/hud/types';
import { speakJarvis } from '@/hooks/useSpeechRecognition';

interface BriefingCardProps {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  autoSpeak?: boolean;
}

export function BriefingCard({ open, onClose, muted, autoSpeak = true }: BriefingCardProps) {
  const [data, setData] = useState<BriefingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useFocusTrap(open, panelRef, close);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch('/api/briefing', { cache: 'no-store' });
        if (!res.ok) return;
        const payload = (await res.json()) as BriefingResponse;
        if (cancelled) return;
        setData(payload);
        if (autoSpeak) speakJarvis(payload.spoken, muted);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, muted, autoSpeak]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command briefing"
        className="hud-panel hud-corners relative max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-sm"
      >
        <div className="flex items-center justify-between border-b border-cyan-500/25 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-300" />
            <h2 className="font-hud-display text-sm font-bold tracking-[0.18em] text-cyan-50 uppercase hud-glow-cyan">
              COMMAND BRIEFING
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close briefing"
            className="cursor-pointer rounded-sm border border-cyan-500/30 p-1 text-cyan-300 hover:text-cyan-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="hud-scroll max-h-[calc(80vh-52px)] overflow-y-auto p-4 font-hud-mono">
          {loading && !data ? (
            <p className="text-xs text-cyan-300">Composing briefing…</p>
          ) : data ? (
            <>
              <p className="font-hud-display text-lg text-cyan-100 hud-glow-cyan">{data.greeting}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">{data.spoken}</p>
              <div className="mt-4 space-y-3">
                {data.sections.map((section) => (
                  <div
                    key={section.title}
                    className="rounded-sm border border-cyan-500/20 bg-[#020a16]/85 p-3"
                  >
                    <h3 className="text-[10px] tracking-[0.18em] text-cyan-400 uppercase">
                      {section.title}
                    </h3>
                    <ul className="mt-2 space-y-1 text-[11px] text-cyan-100/90">
                      {section.lines.map((line) => (
                        <li key={line}>· {line}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-red-300">Unable to load briefing.</p>
          )}
        </div>
      </section>
    </div>
  );
}
