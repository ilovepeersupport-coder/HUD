'use client';

import { Keyboard, X } from 'lucide-react';

interface ShortcutsHelpProps {
  open: boolean;
  onClose: () => void;
}

const ROWS: Array<{ keys: string; action: string }> = [
  { keys: '⌘/Ctrl + K', action: 'Command palette' },
  { keys: '?', action: 'This shortcuts overlay' },
  { keys: '1', action: 'Command dashboard' },
  { keys: '2', action: '3D project map' },
  { keys: '3', action: 'Deployments' },
  { keys: '4', action: 'Activity timeline' },
  { keys: '5', action: 'Alerts drawer' },
  { keys: 'R', action: 'Force sync telemetry' },
  { keys: 'B', action: 'Replay boot sequence' },
  { keys: 'Space (hold)', action: 'Push-to-talk JARVIS' },
  { keys: 'Esc', action: 'Close overlays / exit kiosk' },
  { keys: 'M', action: 'Toggle UI sound effects' },
];

export function ShortcutsHelp({ open, onClose }: ShortcutsHelpProps) {
  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/55 p-6 backdrop-blur-sm">
      <section className="hud-panel hud-corners w-full max-w-md overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-cyan-500/25 px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-cyan-300" />
            <h2 className="font-hud-display text-sm font-bold tracking-[0.16em] text-cyan-50 uppercase">
              SHORTCUTS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-sm border border-cyan-500/30 p-1 text-cyan-300 hover:text-cyan-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="space-y-1.5 p-4 font-hud-mono text-xs">
          {ROWS.map((row) => (
            <li
              key={row.keys}
              className="flex items-center justify-between gap-4 rounded-sm border border-cyan-500/15 bg-[#020a16]/80 px-3 py-2"
            >
              <kbd className="rounded-sm border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] tracking-wider text-cyan-200">
                {row.keys}
              </kbd>
              <span className="text-right text-cyan-100/90">{row.action}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
