/**
 * Dashboard layout preferences — presets, zone collapse/pin/order.
 * Persisted in localStorage only (no secrets).
 */

export type LayoutPreset = 'focus' | 'ops' | 'full' | 'tv';

export type ZoneId = 'ops' | 'code' | 'jarvis';

export type PanelId =
  | 'deployments'
  | 'history'
  | 'inspector'
  | 'repos'
  | 'insights'
  | 'missions'
  | 'bots'
  | 'timeline';

export interface ZoneConfig {
  id: ZoneId;
  label: string;
  panels: PanelId[];
  collapsed: boolean;
  pinned: boolean;
}

export interface LayoutPrefs {
  preset: LayoutPreset;
  zones: ZoneConfig[];
  /** Hidden panels (still listed but not rendered until restored). */
  hiddenPanels: PanelId[];
}

export const LAYOUT_STORAGE_KEY = 'hud_layout_prefs_v1';

export const DEFAULT_ZONES: ZoneConfig[] = [
  {
    id: 'ops',
    label: 'Ops',
    panels: ['deployments', 'history'],
    collapsed: false,
    pinned: true,
  },
  {
    id: 'code',
    label: 'Code',
    panels: ['repos', 'inspector', 'insights'],
    collapsed: false,
    pinned: false,
  },
  {
    id: 'jarvis',
    label: 'JARVIS',
    panels: ['missions', 'bots', 'timeline'],
    collapsed: false,
    pinned: false,
  },
];

const PRESET_OVERRIDES: Record<LayoutPreset, Partial<LayoutPrefs>> = {
  focus: {
    zones: [
      { id: 'code', label: 'Code', panels: ['inspector', 'repos'], collapsed: false, pinned: true },
      { id: 'ops', label: 'Ops', panels: ['deployments'], collapsed: true, pinned: false },
      { id: 'jarvis', label: 'JARVIS', panels: ['missions', 'bots'], collapsed: true, pinned: false },
    ],
  },
  ops: {
    zones: [
      { id: 'ops', label: 'Ops', panels: ['deployments', 'history'], collapsed: false, pinned: true },
      { id: 'code', label: 'Code', panels: ['repos', 'inspector'], collapsed: false, pinned: false },
      { id: 'jarvis', label: 'JARVIS', panels: ['missions'], collapsed: true, pinned: false },
    ],
  },
  full: {
    zones: DEFAULT_ZONES.map((z) => ({ ...z, panels: [...z.panels] })),
  },
  tv: {
    zones: [
      { id: 'ops', label: 'Ops', panels: ['deployments', 'history'], collapsed: false, pinned: true },
      { id: 'jarvis', label: 'JARVIS', panels: ['missions', 'bots'], collapsed: false, pinned: true },
      { id: 'code', label: 'Code', panels: ['inspector'], collapsed: true, pinned: false },
    ],
  },
};

export function createDefaultLayoutPrefs(preset: LayoutPreset = 'full'): LayoutPrefs {
  const override = PRESET_OVERRIDES[preset];
  return {
    preset,
    zones: (override.zones ?? DEFAULT_ZONES).map((z) => ({
      ...z,
      panels: [...z.panels],
    })),
    hiddenPanels: [],
  };
}

export function loadLayoutPrefs(): LayoutPrefs {
  if (typeof window === 'undefined') return createDefaultLayoutPrefs();
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return createDefaultLayoutPrefs();
    const parsed = JSON.parse(raw) as LayoutPrefs;
    if (!parsed?.preset || !Array.isArray(parsed.zones)) {
      return createDefaultLayoutPrefs();
    }
    return {
      ...createDefaultLayoutPrefs(parsed.preset),
      ...parsed,
      zones: parsed.zones.length ? parsed.zones : createDefaultLayoutPrefs(parsed.preset).zones,
      hiddenPanels: Array.isArray(parsed.hiddenPanels) ? parsed.hiddenPanels : [],
    };
  } catch {
    return createDefaultLayoutPrefs();
  }
}

export function saveLayoutPrefs(prefs: LayoutPrefs): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota
  }
}

export function applyPreset(preset: LayoutPreset, prev?: LayoutPrefs): LayoutPrefs {
  const next = createDefaultLayoutPrefs(preset);
  // Preserve hidden panels across preset switches
  if (prev?.hiddenPanels?.length) next.hiddenPanels = [...prev.hiddenPanels];
  return next;
}

export const PRESET_META: Record<
  LayoutPreset,
  { label: string; hint: string }
> = {
  focus: { label: 'Focus', hint: 'Inspector first' },
  ops: { label: 'Ops', hint: 'Deploys & uptime' },
  full: { label: 'Full', hint: 'All zones' },
  tv: { label: 'TV', hint: 'Wall readable' },
};
