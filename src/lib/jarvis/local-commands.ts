export type HudViewMode =
  | 'dashboard'
  | 'map3d'
  | 'timeline'
  | 'deployments'
  | 'alerts';

export type LocalJarvisActionType =
  | 'show_dashboard'
  | 'show_map3d'
  | 'show_deployments'
  | 'show_timeline'
  | 'show_alerts'
  | 'brief_me'
  | 'kiosk_mode'
  | 'sync'
  | 'lock'
  | 'mute'
  | 'unmute'
  | 'open_repo'
  | 'open_repo_github'
  | 'help'
  | 'command_palette';

export interface LocalJarvisAction {
  type: LocalJarvisActionType;
  spoken: string;
  query?: string;
  label: string;
}

export interface FuzzyMatchResult {
  action: LocalJarvisAction;
  confidence: number;
  matchedPhrase: string;
  suggestion?: LocalJarvisAction;
}

const WAKE_WORDS = [
  'hey jarvis',
  'ok jarvis',
  'okay jarvis',
  'jarvis',
  'hey j a r v i s',
];

const FILLER = [
  'please',
  'can you',
  'could you',
  'would you',
  'i want to',
  'i need to',
  'let me',
  'go ahead and',
  'just',
  'now',
  'for me',
  'the',
  'a',
  'an',
  'to',
  'me',
];

const INTENT_PHRASES: Array<{
  type: LocalJarvisActionType;
  phrases: string[];
  spoken: string;
  label: string;
  needsQuery?: boolean;
}> = [
  {
    type: 'show_map3d',
    phrases: [
      'show 3d map',
      'show the 3d map',
      'open 3d',
      'open the 3d',
      'open 3d map',
      'show me the map',
      'show map',
      'project map',
      '3d project map',
      'go to map',
      'switch to 3d',
      '3d map',
      'map view',
    ],
    spoken: 'Switching to the three-dimensional project map.',
    label: 'Show 3D Project Map',
  },
  {
    type: 'show_dashboard',
    phrases: [
      'show dashboard',
      'go to dashboard',
      'open dashboard',
      'command dashboard',
      'show command dashboard',
      'dash',
      'dashboard',
      'main view',
      'home',
    ],
    spoken: 'Returning to the command dashboard.',
    label: 'Show Command Dashboard',
  },
  {
    type: 'show_deployments',
    phrases: [
      'show deployments',
      'open deployments',
      'deployments',
      'deploy status',
      'show deploy status',
      'vercel status',
      'show vercel',
      'cloudflare status',
    ],
    spoken: 'Opening deployments telemetry.',
    label: 'Show Deployments',
  },
  {
    type: 'show_timeline',
    phrases: [
      'show timeline',
      'open timeline',
      'activity timeline',
      'show activity',
      'unified timeline',
      'activity feed',
    ],
    spoken: 'Opening the unified activity timeline.',
    label: 'Show Activity Timeline',
  },
  {
    type: 'show_alerts',
    phrases: [
      'show alerts',
      'open alerts',
      'alerts',
      'show warnings',
      'red alerts',
      'what alerts',
    ],
    spoken: 'Opening the alerts drawer.',
    label: 'Show Alerts',
  },
  {
    type: 'brief_me',
    phrases: [
      'brief me',
      'give me a briefing',
      'status briefing',
      'briefing',
      'status report',
      'give me a status report',
      'summarize',
      'summary',
    ],
    spoken: 'Preparing your command briefing.',
    label: 'Brief Me',
  },
  {
    type: 'kiosk_mode',
    phrases: [
      'kiosk mode',
      'tv mode',
      'enable kiosk',
      'start kiosk',
      'wall mode',
      'auto rotate',
    ],
    spoken: 'Engaging television kiosk mode.',
    label: 'Toggle Kiosk Mode',
  },
  {
    type: 'sync',
    phrases: [
      'sync',
      'refresh',
      'reload',
      'update',
      'sync now',
      'refresh telemetry',
      'reload systems',
      'pull latest',
    ],
    spoken: 'Synchronizing live telemetry now.',
    label: 'Sync Telemetry',
  },
  {
    type: 'lock',
    phrases: [
      'lock',
      'lock it',
      'lock hud',
      'logout',
      'log out',
      'sign out',
      'secure',
      'secure the system',
    ],
    spoken: 'Securing the command center.',
    label: 'Lock HUD',
  },
  {
    type: 'mute',
    phrases: ['mute', 'mute jarvis', 'be quiet', 'silence', 'stop talking'],
    spoken: 'Voice replies muted.',
    label: 'Mute JARVIS',
  },
  {
    type: 'unmute',
    phrases: ['unmute', 'unmute jarvis', 'speak', 'enable voice', 'talk to me'],
    spoken: 'Voice replies enabled.',
    label: 'Unmute JARVIS',
  },
  {
    type: 'help',
    phrases: ['help', 'show shortcuts', 'keyboard shortcuts', 'what can you do', 'commands'],
    spoken: 'Opening keyboard shortcuts help.',
    label: 'Show Shortcuts Help',
  },
  {
    type: 'command_palette',
    phrases: ['command palette', 'palette', 'quick actions', 'open palette'],
    spoken: 'Opening the command palette.',
    label: 'Open Command Palette',
  },
];

function normalizeRaw(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^\w\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripWakeAndFiller(input: string): string {
  let text = normalizeRaw(input);
  for (const wake of WAKE_WORDS) {
    if (text.startsWith(wake)) {
      text = text.slice(wake.length).trim();
      break;
    }
  }
  // Remove common filler phrases repeatedly
  let changed = true;
  while (changed) {
    changed = false;
    for (const filler of FILLER) {
      if (text.startsWith(`${filler} `)) {
        text = text.slice(filler.length + 1).trim();
        changed = true;
      }
      text = text.replace(new RegExp(`\\b${filler}\\b`, 'g'), ' ').replace(/\s+/g, ' ').trim();
    }
  }
  return text;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cur =
        a[i - 1] === b[j - 1]
          ? row[j - 1]
          : 1 + Math.min(row[j - 1], prev, row[j]);
      row[j - 1] = prev;
      prev = cur;
    }
    row[b.length] = prev;
  }
  return row[b.length];
}

function tokenOverlap(a: string, b: string): number {
  const at = new Set(a.split(' ').filter(Boolean));
  const bt = new Set(b.split(' ').filter(Boolean));
  if (at.size === 0 || bt.size === 0) return 0;
  let inter = 0;
  for (const t of at) {
    if (bt.has(t)) inter += 1;
  }
  return inter / Math.max(at.size, bt.size);
}

function scorePhrase(input: string, phrase: string): number {
  if (input === phrase) return 1;
  if (input.includes(phrase) || phrase.includes(input)) {
    return 0.92;
  }
  const maxLen = Math.max(input.length, phrase.length, 1);
  const lev = 1 - levenshtein(input, phrase) / maxLen;
  const overlap = tokenOverlap(input, phrase);
  return Math.max(0, lev * 0.55 + overlap * 0.45);
}

function actionFromIntent(
  type: LocalJarvisActionType,
  spoken: string,
  label: string,
  query?: string,
): LocalJarvisAction {
  return { type, spoken, label, query };
}

function extractOpenRepo(text: string): { query: string; github: boolean } | null {
  const githubMatch = text.match(
    /^(?:open|pull up|show|select|focus|inspect)\s+(.+?)\s+on\s+github$/,
  );
  if (githubMatch?.[1]) {
    return { query: githubMatch[1].trim(), github: true };
  }

  const openMatch = text.match(
    /^(?:open|pull up|show|select|focus|inspect|go to)\s+(?:repo(?:sitory)?\s+)?(.+)$/,
  );
  if (openMatch?.[1]) {
    const q = openMatch[1].trim();
    // Avoid stealing clear view intents
    if (
      /^(3d|map|dashboard|deployments?|timeline|alerts?|briefing)$/.test(q) ||
      q.includes('dashboard') ||
      q.includes('map')
    ) {
      return null;
    }
    return { query: q, github: false };
  }

  // "pull up tabletrx" style after filler strip
  const pullUp = text.match(/^pull up\s+(.+)$/);
  if (pullUp?.[1]) {
    return { query: pullUp[1].trim(), github: false };
  }

  return null;
}

const HIGH = 0.78;
const MEDIUM = 0.58;

export function matchLocalJarvisCommand(raw: string): FuzzyMatchResult | null {
  const cleaned = stripWakeAndFiller(raw);
  if (!cleaned) return null;

  // Explicit open-repo patterns first
  const open = extractOpenRepo(cleaned);
  if (open) {
    return {
      action: actionFromIntent(
        open.github ? 'open_repo_github' : 'open_repo',
        open.github
          ? `Opening ${open.query} on GitHub.`
          : `Opening repository ${open.query}.`,
        open.github ? `Open ${open.query} on GitHub` : `Open repo ${open.query}`,
        open.query,
      ),
      confidence: 0.95,
      matchedPhrase: cleaned,
    };
  }

  type ScoredIntent = {
    type: LocalJarvisActionType;
    phrase: string;
    score: number;
    spoken: string;
    label: string;
  };
  let best: ScoredIntent | null = null;
  let second: ScoredIntent | null = null;

  for (const intent of INTENT_PHRASES) {
    for (const phrase of intent.phrases) {
      const score = scorePhrase(cleaned, phrase);
      if (!best || score > best.score) {
        second = best;
        best = {
          type: intent.type,
          phrase,
          score,
          spoken: intent.spoken,
          label: intent.label,
        };
      } else if (!second || score > second.score) {
        second = {
          type: intent.type,
          phrase,
          score,
          spoken: intent.spoken,
          label: intent.label,
        };
      }
    }
  }

  if (!best || best.score < MEDIUM) return null;

  const action = actionFromIntent(best.type, best.spoken, best.label);
  const result: FuzzyMatchResult = {
    action,
    confidence: best.score,
    matchedPhrase: best.phrase,
  };

  if (best.score < HIGH && second && second.type !== best.type && second.score >= MEDIUM - 0.05) {
    result.suggestion = actionFromIntent(second.type, second.spoken, second.label);
  } else if (best.score < HIGH) {
    result.suggestion = action;
  }

  return result;
}

/** Back-compat wrapper used by existing call sites */
export function parseLocalJarvisCommand(raw: string): LocalJarvisAction | null {
  const match = matchLocalJarvisCommand(raw);
  if (!match || match.confidence < HIGH) return null;
  return match.action;
}

export function listPaletteIntents(): LocalJarvisAction[] {
  return INTENT_PHRASES.map((intent) =>
    actionFromIntent(intent.type, intent.spoken, intent.label),
  );
}

export function viewModeFromLocalAction(action: LocalJarvisAction): HudViewMode | null {
  switch (action.type) {
    case 'show_dashboard':
      return 'dashboard';
    case 'show_map3d':
      return 'map3d';
    case 'show_deployments':
      return 'deployments';
    case 'show_timeline':
      return 'timeline';
    case 'show_alerts':
      return 'alerts';
    default:
      return null;
  }
}

export function getTimeOfDayGreeting(displayName = 'Jeffrey'): string {
  const hour = new Date().getHours();
  const part =
    hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${displayName}.`;
}
