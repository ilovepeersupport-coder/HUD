/**
 * Dashboard layout preferences — presets, zone collapse/pin/order.
 * Persisted in localStorage only (no secrets).
 *
 * v2: Full preset is the dense all-panels command wall (nothing collapsed).
 * Old v1 prefs are migrated so Jeffrey lands on Full after deploy.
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
  | 'timeline'
  | 'minimap';

export interface ZoneConfig {
  id: ZoneId;
  label: string;
  panels: PanelId[];
  collapsed: boolean;
  pinned: boolean;
}

export interface LayoutPrefs {
  version: number;
  preset: LayoutPreset;
  zones: ZoneConfig[];
  /** Hidden panels (still listed but not rendered until restored). */
  hiddenPanels: PanelId[];
}

export const LAYOUT_VERSION = 2;
export const LAYOUT_STORAGE_KEY = 'hud_layout_prefs_v2';
/** Legacy key from the tabbed cleanup pass — cleared on migrate. */
export const LAYOUT_STORAGE_KEY_V1 = 'hud_layout_prefs_v1';

export const DEFAULT_ZONES: ZoneConfig[] = [
  {
    id: 'code',
    label: 'Code',
    panels: ['repos', 'inspector', 'insights', 'minimap'],
    collapsed: false,
    pinned: true,
  },
  {
    id: 'ops',
    label: 'Ops',
    panels: ['deployments', 'history'],
    collapsed: false,
    pinned: true,
  },
  {
    id: 'jarvis',
    label: 'JARVIS',
    panels: ['missions', 'bots', 'timeline'],
    collapsed: false,
    pinned: true,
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
    zones: DEFAULT_ZONES.map((z) => ({
      ...z,
      panels: [...z.panels],
      collapsed: false,
      pinned: true,
    })),
  },
  tv: {
    zones: [
      { id: 'ops', label: 'Ops', panels: ['deployments', 'history'], collapsed: false, pinned: true },
      { id: 'jarvis', label: 'JARVIS', panels: ['missions', 'bots'], collapsed: false, pinned: true },
      { id: 'code', label: 'Code', panels: ['inspector', 'minimap'], collapsed: false, pinned: false },
    ],
  },
};

export function createDefaultLayoutPrefs(preset: LayoutPreset = 'full'): LayoutPrefs {
  const override = PRESET_OVERRIDES[preset];
  return {
    version: LAYOUT_VERSION,
    preset,
    zones: (override.zones ?? DEFAULT_ZONES).map((z) => ({
      ...z,
      panels: [...z.panels],
      collapsed: z.collapsed ?? false,
    })),
    hiddenPanels: [],
  };
}

function migrateFromV1(): LayoutPrefs | null {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY_V1);
    if (!raw) return null;
    // Force Full on migrate so the dense wall is restored after the cleanup pass
    localStorage.removeItem(LAYOUT_STORAGE_KEY_V1);
    return createDefaultLayoutPrefs('full');
  } catch {
    return null;
  }
}

export function loadLayoutPrefs(): LayoutPrefs {
  if (typeof window === 'undefined') return createDefaultLayoutPrefs('full');
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) {
      const migrated = migrateFromV1();
      if (migrated) {
        saveLayoutPrefs(migrated);
        return migrated;
      }
      return createDefaultLayoutPrefs('full');
    }
    const parsed = JSON.parse(raw) as Partial<LayoutPrefs>;
    if (!parsed?.preset || !Array.isArray(parsed.zones) || parsed.version !== LAYOUT_VERSION) {
      const next = createDefaultLayoutPrefs('full');
      saveLayoutPrefs(next);
      return next;
    }
    return {
      ...createDefaultLayoutPrefs(parsed.preset),
      ...parsed,
      version: LAYOUT_VERSION,
      zones: parsed.zones.length
        ? parsed.zones.map((z) => ({ ...z, panels: [...z.panels] }))
        : createDefaultLayoutPrefs(parsed.preset).zones,
      hiddenPanels: Array.isArray(parsed.hiddenPanels) ? parsed.hiddenPanels : [],
    };
  } catch {
    return createDefaultLayoutPrefs('full');
  }
}

export function saveLayoutPrefs(prefs: LayoutPrefs): void {
  try {
    localStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({ ...prefs, version: LAYOUT_VERSION }),
    );
  } catch {
    // ignore quota
  }
}

export function applyPreset(preset: LayoutPreset, prev?: LayoutPrefs): LayoutPrefs {
  const next = createDefaultLayoutPrefs(preset);
  if (prev?.hiddenPanels?.length) next.hiddenPanels = [...prev.hiddenPanels];
  return next;
}

export const PRESET_META: Record<LayoutPreset, { label: string; hint: string }> = {
  focus: { label: 'Focus', hint: 'Inspector first' },
  ops: { label: 'Ops', hint: 'Deploys & uptime' },
  full: { label: 'Full', hint: 'Command wall' },
  tv: { label: 'TV', hint: 'Wall readable' },
};
