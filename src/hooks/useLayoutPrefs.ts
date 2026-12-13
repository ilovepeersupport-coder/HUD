'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  applyPreset,
  createDefaultLayoutPrefs,
  loadLayoutPrefs,
  saveLayoutPrefs,
  type LayoutPrefs,
  type LayoutPreset,
  type ZoneId,
} from '@/lib/hud/layout';

export function useLayoutPrefs() {
  // Match the server's first render; restore this device's preset after hydration.
  const [prefs, setPrefs] = useState<LayoutPrefs>(() => createDefaultLayoutPrefs());
  const [activeZone, setActiveZone] = useState<ZoneId>('code');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const loaded = loadLayoutPrefs();
    setPrefs(loaded);
    const firstOpen =
      loaded.zones.find((z) => !z.collapsed)?.id ?? loaded.zones[0]?.id ?? 'code';
    setActiveZone(firstOpen);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveLayoutPrefs(prefs);
  }, [prefs, hydrated]);

  const setPreset = useCallback((preset: LayoutPreset) => {
    setPrefs((prev) => {
      const next = applyPreset(preset, prev);
      const firstOpen = next.zones.find((z) => !z.collapsed)?.id ?? next.zones[0]?.id ?? 'code';
      setActiveZone(firstOpen);
      return next;
    });
  }, []);

  const toggleCollapse = useCallback((id: ZoneId) => {
    setPrefs((prev) => ({
      ...prev,
      zones: prev.zones.map((z) =>
        z.id === id ? { ...z, collapsed: !z.collapsed } : z,
      ),
    }));
  }, []);

  const togglePin = useCallback((id: ZoneId) => {
    setPrefs((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === id ? { ...z, pinned: !z.pinned } : z)),
    }));
  }, []);

  const moveZone = useCallback((id: ZoneId, dir: -1 | 1) => {
    setPrefs((prev) => {
      const zones = [...prev.zones];
      const idx = zones.findIndex((z) => z.id === id);
      if (idx < 0) return prev;
      const next = idx + dir;
      if (next < 0 || next >= zones.length) return prev;
      const tmp = zones[idx];
      zones[idx] = zones[next];
      zones[next] = tmp;
      return { ...prev, zones };
    });
  }, []);

  return {
    prefs,
    activeZone,
    setActiveZone,
    setPreset,
    toggleCollapse,
    togglePin,
    moveZone,
    tv: prefs.preset === 'tv',
    isDenseWall: prefs.preset === 'full' || prefs.preset === 'tv',
  };
}
