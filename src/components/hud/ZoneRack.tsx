'use client';

import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pin,
  PinOff,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { ZoneConfig, ZoneId } from '@/lib/hud/layout';

interface ZoneRackProps {
  zones: ZoneConfig[];
  activeZone: ZoneId;
  onActiveZone: (id: ZoneId) => void;
  onToggleCollapse: (id: ZoneId) => void;
  onTogglePin: (id: ZoneId) => void;
  onMoveZone: (id: ZoneId, dir: -1 | 1) => void;
  children: (zone: ZoneConfig) => ReactNode;
  tv?: boolean;
}

export function ZoneRack({
  zones,
  activeZone,
  onActiveZone,
  onToggleCollapse,
  onTogglePin,
  onMoveZone,
  children,
  tv = false,
}: ZoneRackProps) {
  const ordered = [...zones].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const active = ordered.find((z) => z.id === activeZone) ?? ordered[0];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div
        role="tablist"
        aria-label="Dashboard zones"
        className="flex shrink-0 flex-wrap items-center gap-1"
      >
        {ordered.map((zone, index) => {
          const selected = zone.id === active?.id;
          return (
            <div key={zone.id} className="flex items-center gap-0.5">
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onActiveZone(zone.id)}
                className={`font-hud-mono flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[10px] tracking-[0.14em] uppercase transition ${
                  selected
                    ? 'border-cyan-300/70 bg-cyan-500/20 text-cyan-50'
                    : 'border-cyan-500/25 bg-[#020a15]/70 text-cyan-300/80 hover:border-cyan-400/50'
                } ${tv ? 'px-3 py-2 text-[11px]' : ''}`}
              >
                {zone.pinned && <Pin className="h-2.5 w-2.5 text-cyan-400" />}
                {zone.label}
                {zone.collapsed && !selected && (
                  <span className="text-slate-500">·</span>
                )}
              </button>
              {selected && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${zone.label} up`}
                    disabled={index === 0}
                    onClick={() => onMoveZone(zone.id, -1)}
                    className="cursor-pointer rounded-sm border border-cyan-500/20 p-1 text-cyan-500/70 hover:text-cyan-200 disabled:opacity-30"
                  >
                    <ChevronUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${zone.label} down`}
                    disabled={index === ordered.length - 1}
                    onClick={() => onMoveZone(zone.id, 1)}
                    className="cursor-pointer rounded-sm border border-cyan-500/20 p-1 text-cyan-500/70 hover:text-cyan-200 disabled:opacity-30"
                  >
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={zone.pinned ? `Unpin ${zone.label}` : `Pin ${zone.label}`}
                    onClick={() => onTogglePin(zone.id)}
                    className="cursor-pointer rounded-sm border border-cyan-500/20 p-1 text-cyan-500/70 hover:text-cyan-200"
                  >
                    {zone.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    aria-label={zone.collapsed ? `Expand ${zone.label}` : `Collapse ${zone.label}`}
                    onClick={() => onToggleCollapse(zone.id)}
                    className="cursor-pointer rounded-sm border border-cyan-500/20 p-1 text-cyan-500/70 hover:text-cyan-200"
                  >
                    <GripVertical className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {active && !active.collapsed && (
        <div
          role="tabpanel"
          aria-label={active.label}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
        >
          {children(active)}
        </div>
      )}
      {active?.collapsed && (
        <button
          type="button"
          onClick={() => onToggleCollapse(active.id)}
          className="font-hud-mono cursor-pointer rounded-sm border border-dashed border-cyan-500/25 px-3 py-6 text-center text-[10px] tracking-wider text-cyan-500/70 uppercase hover:border-cyan-400/50 hover:text-cyan-200"
        >
          Expand {active.label} zone
        </button>
      )}
    </div>
  );
}

interface LayoutPresetBarProps {
  preset: string;
  onChange: (preset: 'focus' | 'ops' | 'full' | 'tv') => void;
}

const PRESETS: Array<{ id: 'focus' | 'ops' | 'full' | 'tv'; label: string }> = [
  { id: 'focus', label: 'Focus' },
  { id: 'ops', label: 'Ops' },
  { id: 'full', label: 'Full' },
  { id: 'tv', label: 'TV' },
];

export function LayoutPresetBar({ preset, onChange }: LayoutPresetBarProps) {
  return (
    <div
      role="group"
      aria-label="Layout presets"
      className="flex shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-[#020a15]/70 p-1"
    >
      {PRESETS.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChange(item.id)}
          aria-pressed={preset === item.id}
          className={`flex-1 cursor-pointer rounded-sm px-2.5 py-1 text-xs font-semibold transition ${
            preset === item.id
              ? 'bg-cyan-300 text-slate-950'
              : 'text-slate-400 hover:text-cyan-100'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
