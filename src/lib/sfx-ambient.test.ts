import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAlertAnnouncementsForTests,
  claimAlertAnnouncement,
} from '@/lib/hud/alert-announce';
import {
  __enableSfxCallLog,
  __getSfxCallLog,
  __resetSfxCallLog,
  __setSfxUnlockedForTests,
  playSfx,
  startAlertKlaxon,
} from '@/lib/sfx';

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, 'sessionStorage', {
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
    value: {
      ...globalThis,
      setInterval: () => {
        throw new Error('Ambient timers must not schedule SFX');
      },
      clearInterval: () => undefined,
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    },
  });
  __resetAlertAnnouncementsForTests();
  __enableSfxCallLog(true);
  __resetSfxCallLog();
  __setSfxUnlockedForTests(true);
});

afterEach(() => {
  __enableSfxCallLog(false);
  __setSfxUnlockedForTests(false);
  vi.restoreAllMocks();
});

describe('alert SFX — no ambient loops', () => {
  it('plays a new critical alert once, then silent on identical poll cycles', () => {
    const entity = 'uptime:https://example.com';

    // Simulate several poll cycles with the same active critical alert
    for (let i = 0; i < 5; i += 1) {
      if (claimAlertAnnouncement(entity, 'active')) {
        startAlertKlaxon();
      }
    }

    expect(__getSfxCallLog().filter((k) => k === 'alertKlaxon')).toHaveLength(1);
    // startAlertKlaxon must not arm a repeating timer (setInterval throws above)
  });

  it('does not fire SFX across unchanged poll cycles', () => {
    __resetSfxCallLog();
    // Already claimed
    claimAlertAnnouncement('ci:acme/repo', 'active');
    startAlertKlaxon(); // first real cue
    __resetSfxCallLog();

    for (let i = 0; i < 8; i += 1) {
      if (claimAlertAnnouncement('ci:acme/repo', 'active')) {
        startAlertKlaxon();
      }
    }

    // Poll ticks with no user action and no state change must stay silent
    expect(__getSfxCallLog()).toEqual([]);
    expect(typeof playSfx).toBe('function');
  });
});
