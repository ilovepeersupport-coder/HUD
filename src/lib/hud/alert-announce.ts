/**
 * Client-side announcement dedupe for red alerts.
 * sessionStorage so remounts/tabs don't re-blare the same entity.
 */

const STORAGE_KEY = 'hud_alert_announced_v2';

export type AlertAnnounceKind = 'active' | 'recovered';

function readSet(): Set<string> {
  if (typeof sessionStorage === 'undefined') return new Set();
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writeSet(set: Set<string>): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...set].slice(-300)));
  } catch {
    // ignore quota
  }
}

export function alertAnnounceKey(entityKey: string, kind: AlertAnnounceKind): string {
  return `${kind}:${entityKey}`;
}

/** Returns true only the first time this entity/kind is announced in this tab session. */
export function claimAlertAnnouncement(entityKey: string, kind: AlertAnnounceKind): boolean {
  const key = alertAnnounceKey(entityKey, kind);
  const set = readSet();
  if (set.has(key)) return false;
  set.add(key);
  // Recovered clears "active" so a future re-failure can announce again
  if (kind === 'recovered') {
    set.delete(alertAnnounceKey(entityKey, 'active'));
  }
  writeSet(set);
  return true;
}

/** Test helper */
export function __resetAlertAnnouncementsForTests(): void {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(STORAGE_KEY);
  }
}
