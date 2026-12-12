/**
 * HUD bot crew — server + client safe metadata only (no secrets / bot IDs).
 * Routing uses canonical `name`; voice/text matching uses `aliases`.
 */

export type BotAccent =
  | 'cyan'
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'orange'
  | 'lime'
  | 'fuchsia'
  | 'teal';

export interface HudBot {
  /** Canonical name sent as targetBot on the webhook */
  name: string;
  role: string;
  accent: BotAccent;
  /** Lucide-ish icon key rendered by the panel */
  icon: string;
  aliases: string[];
}

export const HUD_BOTS: HudBot[] = [
  {
    name: 'X Bot',
    role: 'X / Twitter posts',
    accent: 'sky',
    icon: 'x',
    aliases: ['x bot', 'twitter bot', 'twitter', 'x', 'tweet bot'],
  },
  {
    name: 'EHR Bot',
    role: 'Tabwyn EHR development',
    accent: 'emerald',
    icon: 'heart-pulse',
    aliases: ['ehr bot', 'ehr', 'tabwyn ehr', 'ehr assistant'],
  },
  {
    name: 'Tablet Bot',
    role: 'Bedside tablet',
    accent: 'teal',
    icon: 'tablet',
    aliases: ['tablet bot', 'tablet', 'bedside', 'bedside tablet'],
  },
  {
    name: 'Website Bot',
    role: 'Tabwyn website',
    accent: 'cyan',
    icon: 'globe',
    aliases: ['website bot', 'website', 'site bot', 'tabwyn site', 'web bot'],
  },
  {
    name: 'Github Bot',
    role: 'GitHub operations',
    accent: 'violet',
    icon: 'github',
    aliases: ['github bot', 'git hub', 'git hub bot', 'gh bot', 'gitbot', 'github'],
  },
  {
    name: 'Research Bot',
    role: 'Research',
    accent: 'amber',
    icon: 'search',
    aliases: ['research bot', 'research', 'researcher'],
  },
  {
    name: 'Business Bot',
    role: 'Business ops',
    accent: 'orange',
    icon: 'briefcase',
    aliases: ['business bot', 'business', 'ops bot', 'biz bot'],
  },
  {
    name: 'LinkedIn Bot',
    role: 'LinkedIn',
    accent: 'sky',
    icon: 'linkedin',
    aliases: ['linkedin bot', 'linkedin', 'linked in', 'linked in bot'],
  },
  {
    name: 'YouTube Bot',
    role: 'Awakened One Shorts',
    accent: 'rose',
    icon: 'youtube',
    aliases: ['youtube bot', 'youtube', 'yt bot', 'shorts bot', 'awakened one'],
  },
  {
    name: 'Gmail Bot',
    role: 'Email',
    accent: 'rose',
    icon: 'mail',
    aliases: ['gmail bot', 'gmail', 'email bot', 'mail bot', 'email'],
  },
  {
    name: 'Budget Bot',
    role: 'Bills & budget',
    accent: 'lime',
    icon: 'wallet',
    aliases: ['budget bot', 'budget', 'bills bot', 'bills', 'finance bot'],
  },
  {
    name: 'Usage Bot',
    role: 'Usage telemetry',
    accent: 'fuchsia',
    icon: 'gauge',
    aliases: ['usage bot', 'usage', 'meter bot'],
  },
  {
    name: 'Phone Bot',
    role: 'Phone',
    accent: 'teal',
    icon: 'phone',
    aliases: ['phone bot', 'phone', 'call bot'],
  },
  {
    name: 'AWS Bot',
    role: 'AWS',
    accent: 'orange',
    icon: 'cloud',
    aliases: ['aws bot', 'aws', 'amazon bot', 'cloud bot'],
  },
  {
    name: 'Idea Scout Bot',
    role: 'AI business ideas',
    accent: 'violet',
    icon: 'lightbulb',
    aliases: ['idea scout bot', 'idea scout', 'idea bot', 'scout bot', 'ideas'],
  },
  {
    name: 'CoD Bot',
    role: 'Call of Duty',
    accent: 'amber',
    icon: 'gamepad',
    aliases: ['cod bot', 'cod', 'call of duty', 'call of duty bot'],
  },
  {
    name: 'Grok Bot',
    role: 'General helper',
    accent: 'cyan',
    icon: 'sparkles',
    aliases: ['grok bot', 'grok', 'helper bot', 'general bot'],
  },
  {
    name: 'HUD Bot',
    role: "This HUD's builder",
    accent: 'cyan',
    icon: 'cpu',
    aliases: ['hud bot', 'hud', 'builder bot', 'jarvis bot'],
  },
];

export const DEFAULT_TARGET_BOT = 'HUD Bot';

const ACCENT_HEX: Record<BotAccent, string> = {
  cyan: '#22d3ee',
  sky: '#38bdf8',
  emerald: '#34d399',
  amber: '#fbbf24',
  violet: '#a78bfa',
  rose: '#fb7185',
  orange: '#fb923c',
  lime: '#a3e635',
  fuchsia: '#e879f9',
  teal: '#2dd4bf',
};

export function botAccentHex(accent: BotAccent): string {
  return ACCENT_HEX[accent];
}

export function listBots(): HudBot[] {
  return HUD_BOTS;
}

export function getBotByName(name: string | null | undefined): HudBot | null {
  if (!name) return null;
  const needle = name.trim().toLowerCase();
  return (
    HUD_BOTS.find((bot) => bot.name.toLowerCase() === needle) ||
    HUD_BOTS.find((bot) => bot.aliases.some((alias) => alias === needle)) ||
    null
  );
}

function normalize(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^\w\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface BotAddressMatch {
  bot: HudBot;
  /** Remaining request after stripping the address */
  botMessage: string;
  /** Matched alias / name phrase */
  matchedAs: string;
}

/**
 * Detect commands that address a crew bot:
 *   "ask X Bot to …", "tell EHR Bot …", "X Bot, …", "hey tablet …"
 */
export function parseBotAddress(raw: string): BotAddressMatch | null {
  const cleaned = normalize(raw);
  if (!cleaned) return null;

  // Sort longer aliases first to avoid partial steals ("git hub bot" before "git")
  const catalog = HUD_BOTS.flatMap((bot) =>
    [bot.name.toLowerCase(), ...bot.aliases]
      .map((alias) => ({ bot, alias: normalize(alias) }))
      .filter((entry) => entry.alias.length > 0),
  ).sort((a, b) => b.alias.length - a.alias.length);

  for (const { bot, alias } of catalog) {
    const patterns = [
      new RegExp(`^(?:ask|tell|message|ping|have)\\s+${escapeReg(alias)}(?:\\s+to)?\\s+(.+)$`),
      new RegExp(`^${escapeReg(alias)}\\s*[,:]\\s*(.+)$`),
      new RegExp(`^${escapeReg(alias)}\\s+(.+)$`),
    ];
    for (const pattern of patterns) {
      const match = cleaned.match(pattern);
      if (match?.[1]?.trim()) {
        // Don't steal pure local intents that merely mention a word like "website"
        const remainder = match[1].trim();
        if (remainder.length < 2) continue;
        return { bot, botMessage: remainder, matchedAs: alias };
      }
    }
  }

  return null;
}

function escapeReg(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
