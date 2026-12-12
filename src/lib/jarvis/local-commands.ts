import type { HudViewMode } from '@/components/hud/TopHeader';

export type LocalJarvisAction =
  | { type: 'show_dashboard'; spoken: string }
  | { type: 'show_map3d'; spoken: string }
  | { type: 'sync'; spoken: string }
  | { type: 'lock'; spoken: string }
  | { type: 'open_repo'; query: string; spoken: string };

function normalizeCommand(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^\w\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseLocalJarvisCommand(raw: string): LocalJarvisAction | null {
  const text = normalizeCommand(raw);
  if (!text) return null;

  if (
    /^(show|open|switch to|go to)?\s*(the\s+)?(3d(\s+project)?\s+map|project map|map)$/.test(text) ||
    text === '3d' ||
    text === 'map'
  ) {
    return { type: 'show_map3d', spoken: 'Switching to the three-dimensional project map.' };
  }

  if (
    /^(show|open|switch to|go to)?\s*(the\s+)?(command\s+)?dashboard$/.test(text) ||
    text === 'dash' ||
    text === 'dashboard'
  ) {
    return { type: 'show_dashboard', spoken: 'Returning to the command dashboard.' };
  }

  if (
    /^(sync|refresh|reload)(\s+(now|telemetry|systems|all))?$/.test(text) ||
    text === 'update'
  ) {
    return { type: 'sync', spoken: 'Synchronizing live telemetry now.' };
  }

  if (/^(lock|logout|log out|sign out|secure)$/.test(text)) {
    return { type: 'lock', spoken: 'Securing the command center.' };
  }

  const openMatch = text.match(/^(?:open|select|focus|inspect)\s+(?:repo(?:sitory)?\s+)?(.+)$/);
  if (openMatch?.[1]) {
    const query = openMatch[1].trim();
    if (query) {
      return {
        type: 'open_repo',
        query,
        spoken: `Opening repository ${query}.`,
      };
    }
  }

  return null;
}

export function viewModeFromLocalAction(action: LocalJarvisAction): HudViewMode | null {
  if (action.type === 'show_dashboard') return 'dashboard';
  if (action.type === 'show_map3d') return 'map3d';
  return null;
}
