'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Cloud,
  Cpu,
  Gamepad2,
  Gauge,
  Github,
  Globe,
  HeartPulse,
  Lightbulb,
  Linkedin,
  Mail,
  Phone,
  Search,
  Send,
  Sparkles,
  Tablet,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { botAccentHex, listBots, type HudBot } from '@/lib/bots';
import { formatRelativeTime } from '@/lib/format';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';

type BotStatus = 'idle' | 'working' | 'replied';

interface BotsPanelProps {
  missions: JarvisCommandRecord[];
  commands: JarvisCommandRecord[];
  onSend: (targetBot: string, message: string) => Promise<void> | void;
  compact?: boolean;
  /** When set, open compose for this bot (e.g. from command palette). */
  focusBotName?: string | null;
  onFocusBotConsumed?: () => void;
}

function BotIcon({ icon, className }: { icon: string; className?: string }) {
  const props = { className: className ?? 'h-4 w-4' };
  switch (icon) {
    case 'x':
      return <span className={`${props.className} font-hud-display font-bold`}>𝕏</span>;
    case 'heart-pulse':
      return <HeartPulse {...props} />;
    case 'tablet':
      return <Tablet {...props} />;
    case 'globe':
      return <Globe {...props} />;
    case 'github':
      return <Github {...props} />;
    case 'search':
      return <Search {...props} />;
    case 'briefcase':
      return <Briefcase {...props} />;
    case 'linkedin':
      return <Linkedin {...props} />;
    case 'youtube':
      return <span className={`${props.className} font-bold`}>▶</span>;
    case 'mail':
      return <Mail {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'gauge':
      return <Gauge {...props} />;
    case 'phone':
      return <Phone {...props} />;
    case 'cloud':
      return <Cloud {...props} />;
    case 'lightbulb':
      return <Lightbulb {...props} />;
    case 'gamepad':
      return <Gamepad2 {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'cpu':
      return <Cpu {...props} />;
    default:
      return <Users {...props} />;
  }
}

function statusForBot(
  bot: HudBot,
  missions: JarvisCommandRecord[],
  commands: JarvisCommandRecord[],
): { status: BotStatus; latest: JarvisCommandRecord | null } {
  const related = [...missions, ...commands].filter(
    (cmd) => cmd.targetBot === bot.name || cmd.bot === bot.name,
  );
  related.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const latest = related[0] ?? null;
  if (!latest) return { status: 'idle', latest: null };
  if (
    latest.missionStatus === 'working' ||
    latest.missionStatus === 'queued' ||
    latest.status === 'sent' ||
    latest.status === 'received'
  ) {
    return { status: 'working', latest };
  }
  if (
    latest.status === 'answered' ||
    latest.status === 'handed_off' ||
    latest.missionStatus === 'done'
  ) {
    return { status: 'replied', latest };
  }
  return { status: 'idle', latest };
}

const STATUS_DOT: Record<BotStatus, string> = {
  idle: 'bg-slate-500',
  working: 'bg-amber-400 shadow-[0_0_8px_#f59e0b] animate-pulse',
  replied: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
};

export function BotsPanel({
  missions,
  commands,
  onSend,
  compact = false,
  focusBotName = null,
  onFocusBotConsumed,
}: BotsPanelProps) {
  const bots = useMemo(() => listBots(), []);
  const [selected, setSelected] = useState<HudBot | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const composeRef = useRef<HTMLDivElement | null>(null);
  const closeCompose = useCallback(() => setSelected(null), []);
  useFocusTrap(Boolean(selected), composeRef, closeCompose);

  useEffect(() => {
    if (!focusBotName) return;
    const match = bots.find((bot) => bot.name === focusBotName) ?? null;
    setSelected(match);
    onFocusBotConsumed?.();
  }, [bots, focusBotName, onFocusBotConsumed]);

  async function handleSend(event?: FormEvent) {
    event?.preventDefault();
    if (!selected || !draft.trim() || sending) return;
    setSending(true);
    try {
      await onSend(selected.name, draft.trim());
      setDraft('');
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      className={`hud-panel hud-corners flex min-h-0 flex-col overflow-hidden rounded-sm ${
        compact ? '' : 'flex-1'
      }`}
    >
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-cyan-400" />
          <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
            BOT CREW
          </h3>
        </div>
        <span className="font-hud-mono text-[10px] text-cyan-400/80">{bots.length}</span>
      </div>

      <div
        className={`hud-scroll grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto p-2.5 ${
          compact ? 'grid-cols-3' : 'grid-cols-2 xl:grid-cols-3'
        }`}
      >
        {bots.map((bot) => {
          const { status, latest } = statusForBot(bot, missions, commands);
          const hex = botAccentHex(bot.accent);
          const active = selected?.name === bot.name;
          return (
            <button
              key={bot.name}
              type="button"
              onClick={() => setSelected(bot)}
              className={`cursor-pointer rounded-sm border text-left transition ${
                compact ? 'p-1.5' : 'p-2.5'
              } ${
                active
                  ? 'border-cyan-300/70 bg-cyan-500/15 shadow-[0_0_16px_rgba(0,229,255,0.2)]'
                  : 'border-cyan-500/20 bg-[#020812]/85 hover:border-cyan-400/45'
              }`}
              style={{ boxShadow: active ? `0 0 18px ${hex}33` : undefined }}
              title={bot.role}
            >
              <div className="flex items-start justify-between gap-1">
                <div
                  className={`flex items-center justify-center rounded-sm border ${
                    compact ? 'h-6 w-6' : 'h-7 w-7'
                  }`}
                  style={{ borderColor: `${hex}66`, color: hex, background: `${hex}18` }}
                >
                  <BotIcon icon={bot.icon} className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                </div>
                <span className={`mt-0.5 h-2 w-2 rounded-full ${STATUS_DOT[status]}`} title={status} />
              </div>
              <p
                className={`mt-1.5 truncate font-hud-mono font-semibold text-cyan-50 ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {bot.name}
              </p>
              {!compact && <p className="truncate text-[9px] text-slate-400">{bot.role}</p>}
              {latest?.message && !compact && (
                <p className="mt-1.5 line-clamp-2 text-[9px] leading-snug text-cyan-200/80">
                  {latest.message}
                </p>
              )}
              {latest && !compact && (
                <p className="mt-1 text-[8px] text-slate-500">
                  {formatRelativeTime(latest.updatedAt)}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {selected && (
        <div
          ref={composeRef}
          role="dialog"
          aria-label={`Compose message to ${selected.name}`}
          className="hud-scroll max-h-[80%] overflow-y-auto border-t border-cyan-500/20 bg-[#020914]/95 p-3"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-hud-mono rounded-sm border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] text-cyan-100">
                → {selected.name}
              </span>
              <span className="font-hud-mono text-[9px] text-slate-500">{selected.role}</span>
            </div>
            <button
              type="button"
              onClick={closeCompose}
              aria-label="Close bot compose"
              className="cursor-pointer rounded-sm border border-cyan-500/30 p-1 text-cyan-400 hover:text-cyan-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${selected.name}…`}
              className="font-hud-mono h-9 min-w-0 flex-1 rounded-sm border border-cyan-500/35 bg-[#020914]/85 px-3 text-xs text-cyan-100 outline-none focus:border-cyan-300/70"
              aria-label={`Message ${selected.name}`}
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/40 bg-cyan-500/15 px-3 text-[11px] tracking-wider text-cyan-100 uppercase disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
          <BotHistory
            botName={selected.name}
            missions={missions}
            commands={commands}
          />
        </div>
      )}
    </section>
  );
}

function BotHistory({
  botName,
  missions,
  commands,
}: {
  botName: string;
  missions: JarvisCommandRecord[];
  commands: JarvisCommandRecord[];
}) {
  const items = useMemo(() => {
    return [...missions, ...commands]
      .filter((cmd) => cmd.targetBot === botName || cmd.bot === botName)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, 6);
  }, [botName, commands, missions]);

  if (items.length === 0) {
    return (
      <p className="mt-2 font-hud-mono text-[9px] text-slate-500">
        No missions yet for {botName}.
      </p>
    );
  }

  return (
    <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto font-hud-mono">
      {items.map((item) => (
        <li
          key={item.commandId}
          className="rounded-sm border border-cyan-500/15 bg-[#030d1c]/80 px-2 py-1.5 text-[9px]"
        >
          <div className="flex justify-between gap-2 text-slate-500">
            <span>{item.missionStatus || item.status}</span>
            <span>{formatRelativeTime(item.updatedAt)}</span>
          </div>
          <p className="mt-0.5 text-cyan-100/90">
            {item.message || item.botMessage || item.command}
          </p>
        </li>
      ))}
    </ul>
  );
}
