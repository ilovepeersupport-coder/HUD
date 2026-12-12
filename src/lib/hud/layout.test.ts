import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LAYOUT_STORAGE_KEY,
  LAYOUT_STORAGE_KEY_V1,
  LAYOUT_VERSION,
  createDefaultLayoutPrefs,
  loadLayoutPrefs,
} from '@/lib/hud/layout';

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
    },
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: globalThis,
  });
});

afterEach(() => {
  store.clear();
});

describe('layout prefs v2 migration', () => {
  it('defaults to Full with nothing collapsed', () => {
    const prefs = createDefaultLayoutPrefs('full');
    expect(prefs.version).toBe(LAYOUT_VERSION);
    expect(prefs.preset).toBe('full');
    expect(prefs.zones.every((z) => !z.collapsed)).toBe(true);
    expect(prefs.zones.some((z) => z.panels.includes('minimap'))).toBe(true);
  });

  it('migrates v1 localStorage to Full dense wall', () => {
    localStorage.setItem(
      LAYOUT_STORAGE_KEY_V1,
      JSON.stringify({
        preset: 'focus',
        zones: [{ id: 'code', label: 'Code', panels: ['inspector'], collapsed: true, pinned: false }],
        hiddenPanels: [],
      }),
    );
    const prefs = loadLayoutPrefs();
    expect(prefs.preset).toBe('full');
    expect(prefs.version).toBe(LAYOUT_VERSION);
    expect(localStorage.getItem(LAYOUT_STORAGE_KEY_V1)).toBeNull();
    expect(localStorage.getItem(LAYOUT_STORAGE_KEY)).toBeTruthy();
  });
});
