'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  History,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { speakJarvis, useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { formatRelativeTime } from '@/lib/format';
import { parseLocalJarvisCommand } from '@/lib/jarvis/local-commands';
import type {
  JarvisCommandRecord,
  JarvisCommandSource,
  JarvisCommandStatus,
  JarvisCommandsResponse,
  JarvisCommandSubmitResponse,
} from '@/lib/jarvis/types';
import type { RepoSummary } from '@/lib/github/types';
import type { HudViewMode } from './TopHeader';

const MUTE_STORAGE_KEY = 'hud_jarvis_muted_v1';
const LOG_OPEN_STORAGE_KEY = 'hud_jarvis_log_open_v1';

interface JarvisCommandBarProps {
  repos: RepoSummary[];
  onChangeView: (mode: HudViewMode) => void;
  onSync: () => void;
  onLock: () => void;
  onOpenRepo: (repo: RepoSummary) => void;
}

function statusMeta(status: JarvisCommandStatus) {
  switch (status) {
    case 'sent':
      return {
        label: 'SENT',
        className: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
      };
    case 'received':
      return {
        label: 'RECEIVED',
        className: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
      };
    case 'answered':
      return {
        label: 'ANSWERED',
        className: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300',
      };
    case 'handed_off':
      return {
        label: 'HANDED OFF',
        className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
      };
    case 'local':
      return {
        label: 'LOCAL',
        className: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
      };
    case 'error':
    default:
      return {
        label: 'ERROR',
        className: 'border-red-500/50 bg-red-500/15 text-red-200',
      };
  }
}

function isPendingStatus(status: JarvisCommandStatus): boolean {
  return status === 'sent' || status === 'received';
}

function matchRepo(repos: RepoSummary[], query: string): RepoSummary | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return (
    repos.find((r) => r.name.toLowerCase() === q) ||
    repos.find((r) => r.fullName.toLowerCase() === q) ||
    repos.find((r) => r.fullName.toLowerCase().endsWith(`/${q}`)) ||
    repos.find((r) => r.name.toLowerCase().includes(q)) ||
    repos.find((r) => r.fullName.toLowerCase().includes(q)) ||
    null
  );
}

function ListeningOrb({ active }: { active: boolean }) {
  return (
    <div
      className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition ${
        active
          ? 'border-cyan-300 bg-cyan-400/20 shadow-[0_0_22px_rgba(0,229,255,0.55)]'
          : 'border-cyan-400/50 bg-cyan-500/10 shadow-[0_0_14px_rgba(0,229,255,0.22)]'
      }`}
      aria-hidden="true"
    >
      {active && (
        <>
          <span className="absolute inset-0 animate-ping rounded-full bg-cyan-400/20" />
          <span className="absolute -inset-1 rounded-full border border-cyan-300/40 animate-hud-pulse" />
        </>
      )}
      <Sparkles className={`relative h-4 w-4 ${active ? 'text-cyan-100' : 'text-cyan-300'}`} />
    </div>
  );
}

function Waveform({ active }: { active: boolean }) {
  return (
    <div className="hidden h-5 items-center gap-0.5 px-1 md:flex" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
        <span
          key={bar}
          className={`w-[2px] rounded-full ${
            active ? 'animate-hud-wave bg-cyan-300' : 'bg-cyan-400/45'
          }`}
          style={{
            height: active ? `${8 + ((bar * 5) % 12)}px` : '6px',
            animationDelay: active ? `${bar * 110}ms` : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function JarvisCommandBar({
  repos,
  onChangeView,
  onSync,
  onLock,
  onOpenRepo,
}: JarvisCommandBarProps) {
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [commands, setCommands] = useState<JarvisCommandRecord[]>([]);
  const [storageMode, setStorageMode] = useState<'upstash' | 'ephemeral'>('ephemeral');
  const [webhookConfigured, setWebhookConfigured] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const inputFocusedRef = useRef(false);
  const spokenIdsRef = useRef<Set<string>>(new Set());
  const holdActiveRef = useRef(false);
  const inputRef = useRef(input);
  const interimRef = useRef('');
  inputRef.current = input;

  const hasPending = useMemo(
    () => commands.some((cmd) => isPendingStatus(cmd.status)),
    [commands],
  );

  useEffect(() => {
    try {
      setMuted(localStorage.getItem(MUTE_STORAGE_KEY) === '1');
      setLogOpen(localStorage.getItem(LOG_OPEN_STORAGE_KEY) === '1');
    } catch {
      // ignore
    }
  }, []);

  const persistMuted = useCallback((next: boolean) => {
    setMuted(next);
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  const persistLogOpen = useCallback((next: boolean) => {
    setLogOpen(next);
    try {
      localStorage.setItem(LOG_OPEN_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  const refreshCommands = useCallback(async () => {
    try {
      const res = await fetch('/api/jarvis/commands', { cache: 'no-store' });
      if (!res.ok) return;
      const payload = (await res.json()) as JarvisCommandsResponse;
      setCommands(payload.commands);
      setStorageMode(payload.storage);
      setWebhookConfigured(payload.webhookConfigured);

      for (const cmd of payload.commands) {
        const speakable =
          (cmd.status === 'answered' || cmd.status === 'handed_off' || cmd.status === 'local') &&
          Boolean(cmd.message);
        if (!speakable) continue;
        const key = `${cmd.commandId}:${cmd.status}:${cmd.updatedAt}`;
        if (spokenIdsRef.current.has(key)) continue;
        spokenIdsRef.current.add(key);
        if (cmd.message) speakJarvis(cmd.message, muted);
      }
    } catch {
      // keep last known log on transient failure
    }
  }, [muted]);

  useEffect(() => {
    void refreshCommands();
  }, [refreshCommands]);

  useEffect(() => {
    const intervalMs = hasPending ? 3_000 : 30_000;
    const timer = window.setInterval(() => {
      void refreshCommands();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasPending, refreshCommands]);

  const upsertCommand = useCallback((record: JarvisCommandRecord) => {
    setCommands((prev) => {
      const without = prev.filter((item) => item.commandId !== record.commandId);
      return [record, ...without].slice(0, 40);
    });
  }, []);

  const resolveLocal = useCallback(
    (
      raw: string,
    ): {
      actionTaken: boolean;
      status: 'local' | 'error';
      message: string;
    } | null => {
      const action = parseLocalJarvisCommand(raw);
      if (!action) return null;

      let message = action.spoken;
      if (action.type === 'show_dashboard') {
        onChangeView('dashboard');
      } else if (action.type === 'show_map3d') {
        onChangeView('map3d');
      } else if (action.type === 'sync') {
        onSync();
      } else if (action.type === 'lock') {
        onLock();
      } else if (action.type === 'open_repo') {
        const matched = matchRepo(repos, action.query);
        if (!matched) {
          return {
            actionTaken: true,
            status: 'error',
            message: `I couldn't find a repository matching ${action.query}.`,
          };
        }
        onOpenRepo(matched);
        onChangeView('dashboard');
        message = `Opening ${matched.name}.`;
      }

      return { actionTaken: true, status: 'local', message };
    },
    [onChangeView, onLock, onOpenRepo, onSync, repos],
  );

  const submitCommand = useCallback(
    async (raw: string, source: JarvisCommandSource) => {
      const command = raw.trim();
      if (!command || submitting) return;

      setNotice(null);
      setSubmitting(true);
      persistLogOpen(true);

      try {
        const local = resolveLocal(command);
        if (local) {
          const res = await fetch('/api/jarvis/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              command,
              source: 'local',
              local: true,
              status: local.status,
              message: local.message,
            }),
          });
          const payload = (await res.json()) as JarvisCommandSubmitResponse;
          if (payload.command) {
            upsertCommand(payload.command);
            setStorageMode(payload.storage);
            setWebhookConfigured(payload.webhookConfigured);
          }
          speakJarvis(local.message, muted);
          setInput('');
          inputRef.current = '';
          return;
        }

        const res = await fetch('/api/jarvis/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command,
            source: source === 'voice' ? 'voice' : 'text',
          }),
        });
        const payload = (await res.json()) as JarvisCommandSubmitResponse & { error?: string };

        if (payload.command) {
          upsertCommand(payload.command);
          setStorageMode(payload.storage);
          setWebhookConfigured(payload.webhookConfigured);
        }

        setInput('');
        inputRef.current = '';

        if (!res.ok || !payload.ok) {
          const err =
            payload.error ||
            payload.command?.message ||
            'JARVIS command uplink failed.';
          setNotice(err);
          if (err.toUpperCase().includes('WEBHOOK NOT CONFIGURED')) {
            speakJarvis('Webhook not configured.', muted);
          }
          return;
        }

        speakJarvis('Command sent.', muted);
      } catch {
        setNotice('Unable to reach JARVIS command endpoint.');
      } finally {
        setSubmitting(false);
        void refreshCommands();
      }
    },
    [muted, persistLogOpen, refreshCommands, resolveLocal, submitting, upsertCommand],
  );

  const {
    supported: voiceSupported,
    listening,
    interimTranscript,
    error: voiceError,
    start: startListening,
    stop: stopListening,
    clearInterim,
  } = useSpeechRecognition({
    onFinal: (transcript) => {
      // Accumulate finals into the input while holding push-to-talk
      setInput((prev) => {
        const next = `${prev} ${transcript}`.replace(/\s+/g, ' ').trim();
        inputRef.current = next;
        return next;
      });
    },
  });

  interimRef.current = interimTranscript;

  const beginPushToTalk = useCallback(() => {
    if (!voiceSupported || submitting) {
      if (!voiceSupported) {
        setNotice('VOICE UNAVAILABLE // Web Speech API not supported in this browser.');
      }
      return;
    }
    holdActiveRef.current = true;
    clearInterim();
    interimRef.current = '';
    startListening();
  }, [clearInterim, startListening, submitting, voiceSupported]);

  const endPushToTalk = useCallback(() => {
    if (!holdActiveRef.current) return;
    holdActiveRef.current = false;
    stopListening();
    const finalText = [inputRef.current, interimRef.current]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    clearInterim();
    interimRef.current = '';
    if (finalText) {
      void submitCommand(finalText, 'voice');
    }
  }, [clearInterim, stopListening, submitCommand]);

  // Global pointer/keyboard release ends push-to-talk (avoids mouseleave when the VOICE button reflows)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (inputFocusedRef.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.repeat) return;
      event.preventDefault();
      beginPushToTalk();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (!holdActiveRef.current) return;
      event.preventDefault();
      endPushToTalk();
    };

    const onPointerUp = () => {
      if (holdActiveRef.current) endPushToTalk();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchend', onPointerUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onPointerUp);
      window.removeEventListener('touchend', onPointerUp);
    };
  }, [beginPushToTalk, endPushToTalk]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCommand(input, 'text');
  }

  const displayValue = interimTranscript
    ? `${input}${input ? ' ' : ''}${interimTranscript}`.trim()
    : input;

  return (
    <footer className="hud-panel relative z-30 shrink-0 border-x-0 border-b-0 px-4 py-2.5">
      {/* Activity Log Overlay */}
      {logOpen && (
        <div className="absolute bottom-[calc(100%+8px)] left-4 right-4 z-40 mx-auto max-w-3xl overflow-hidden rounded-sm border border-cyan-400/35 bg-[#020914]/96 shadow-[0_0_28px_rgba(0,229,255,0.18)] backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-cyan-500/25 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-cyan-400" />
              <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
                JARVIS ACTIVITY LOG
              </h3>
              {storageMode === 'ephemeral' ? (
                <span className="font-hud-mono rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-300">
                  EPHEMERAL LOG
                </span>
              ) : (
                <span className="font-hud-mono rounded-sm border border-cyan-400/40 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] text-cyan-300">
                  UPSTASH
                </span>
              )}
              {!webhookConfigured && (
                <span className="font-hud-mono rounded-sm border border-red-500/40 bg-red-500/10 px-1.5 py-0.5 text-[9px] text-red-200">
                  WEBHOOK NOT CONFIGURED
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => persistLogOpen(false)}
              className="cursor-pointer rounded-sm border border-cyan-500/30 p-1 text-cyan-300 hover:border-cyan-300 hover:text-cyan-100"
              aria-label="Close JARVIS activity log"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="hud-scroll max-h-[22rem] space-y-2 overflow-y-auto p-3 font-hud-mono">
            {commands.length === 0 ? (
              <div className="rounded-sm border border-cyan-500/20 bg-[#020812]/80 p-4 text-center text-xs text-slate-400">
                No commands yet. Try &ldquo;show 3D map&rdquo;, &ldquo;sync&rdquo;, or ask JARVIS anything else.
              </div>
            ) : (
              commands.map((cmd) => {
                const meta = statusMeta(cmd.status);
                return (
                  <div
                    key={cmd.commandId}
                    className="rounded-sm border border-cyan-500/20 bg-[#030d1c]/85 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-cyan-50">{cmd.command}</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {cmd.source.toUpperCase()} · {formatRelativeTime(cmd.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] tracking-wider uppercase ${meta.className}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    {cmd.message && (
                      <p className="mt-2 text-[11px] leading-relaxed text-cyan-100/90">
                        {cmd.message}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {cmd.timeline.map((event, idx) => {
                        const step = statusMeta(event.status);
                        return (
                          <span
                            key={`${cmd.commandId}-${idx}-${event.at}`}
                            className={`rounded-sm border px-1.5 py-0.5 text-[9px] tracking-wider uppercase ${step.className}`}
                            title={event.at}
                          >
                            {step.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {(notice || voiceError) && (
        <div className="mb-2 flex items-center justify-between rounded-sm border border-amber-400/35 bg-amber-950/30 px-3 py-1.5 font-hud-mono text-[10px] text-amber-200">
          <span>{notice || voiceError}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-3 cursor-pointer text-amber-300/80 hover:text-amber-100"
          >
            DISMISS
          </button>
        </div>
      )}

      <div className="flex items-center gap-3">
        {/* JARVIS Core Badge + Listening Orb / Waveform */}
        <div className="flex shrink-0 items-center gap-2.5">
          <ListeningOrb active={listening} />
          <div className="hidden leading-tight sm:block">
            <div className="flex items-center gap-1.5">
              <span className="font-hud-display text-xs font-bold tracking-[0.2em] text-cyan-100">
                J.A.R.V.I.S.
              </span>
              <span
                className={`font-hud-mono rounded-sm border px-1.5 py-0.5 text-[9px] uppercase ${
                  listening
                    ? 'border-cyan-300/70 bg-cyan-400/20 text-cyan-100 shadow-[0_0_12px_rgba(0,229,255,0.35)]'
                    : 'border-cyan-400/40 bg-cyan-500/10 text-cyan-300'
                }`}
              >
                {listening ? 'LISTENING' : 'LIVE'}
              </span>
            </div>
            <p className="font-hud-mono text-[9px] text-slate-400">
              {listening
                ? 'PUSH-TO-TALK ACTIVE // RELEASE TO SEND'
                : 'VOICE + COMMAND INTERFACE'}
            </p>
          </div>
          <Waveform active={listening} />
        </div>

        {/* Command Input Form */}
        <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              beginPushToTalk();
            }}
            onTouchStart={(e) => {
              e.preventDefault();
              beginPushToTalk();
            }}
            title={
              voiceSupported
                ? 'Hold to talk (or hold Space when input is not focused)'
                : 'Web Speech API unavailable in this browser'
            }
            className={`font-hud-mono flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border px-3 text-[11px] tracking-wider uppercase transition ${
              listening
                ? 'border-cyan-300 bg-cyan-400/25 text-cyan-50 shadow-[0_0_18px_rgba(0,229,255,0.35)]'
                : voiceSupported
                  ? 'border-cyan-500/35 bg-cyan-950/40 text-cyan-300 hover:border-cyan-300 hover:bg-cyan-500/15 hover:text-cyan-100'
                  : 'border-slate-600/50 bg-slate-900/40 text-slate-400'
            }`}
          >
            {voiceSupported ? (
              listening ? <Mic className="h-3.5 w-3.5 animate-hud-pulse" /> : <Mic className="h-3.5 w-3.5" />
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden lg:inline">{listening ? 'LISTEN' : 'VOICE'}</span>
          </button>

          <input
            type="text"
            value={displayValue}
            onChange={(e) => {
              if (listening) return;
              setInput(e.target.value);
            }}
            onFocus={() => {
              inputFocusedRef.current = true;
            }}
            onBlur={() => {
              inputFocusedRef.current = false;
            }}
            placeholder='JARVIS // "show 3D map", "sync", "open CoD-Discord-Bot", or ask anything…'
            aria-label="JARVIS command bar"
            disabled={submitting}
            className={`font-hud-mono h-9 flex-1 rounded-sm border bg-[#020914]/85 px-3.5 text-xs text-cyan-100 placeholder-cyan-700/90 outline-none transition focus:border-cyan-300/70 ${
              listening
                ? 'border-cyan-300/70 shadow-[0_0_16px_rgba(0,229,255,0.2)]'
                : 'border-cyan-500/35'
            }`}
          />

          <button
            type="button"
            onClick={() => persistMuted(!muted)}
            title={muted ? 'Unmute JARVIS voice replies' : 'Mute JARVIS voice replies'}
            className={`flex h-9 cursor-pointer items-center justify-center rounded-sm border px-2.5 transition ${
              muted
                ? 'border-slate-600/50 bg-slate-900/40 text-slate-400'
                : 'border-cyan-500/35 bg-cyan-950/40 text-cyan-300 hover:border-cyan-300 hover:text-cyan-100'
            }`}
            aria-label={muted ? 'Unmute JARVIS' : 'Mute JARVIS'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => persistLogOpen(!logOpen)}
            title="Toggle JARVIS activity log"
            className={`font-hud-mono flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 text-[11px] tracking-wider uppercase transition ${
              logOpen
                ? 'border-cyan-300/70 bg-cyan-500/20 text-cyan-100'
                : 'border-cyan-500/35 bg-cyan-950/40 text-cyan-300 hover:border-cyan-300 hover:text-cyan-100'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">LOG</span>
            {hasPending && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
            )}
          </button>

          <button
            type="submit"
            disabled={submitting || !displayValue.trim()}
            className="font-hud-mono flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/40 bg-cyan-500/10 px-3.5 text-[11px] tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? <Zap className="h-3.5 w-3.5 animate-pulse" /> : <Send className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">SEND</span>
          </button>
        </form>

        <div className="hidden items-center gap-2 font-hud-mono text-[10px] text-slate-500 2xl:flex">
          <span>[SPACE] PTT</span>
          <span>[1] DASH</span>
          <span>[2] 3D</span>
          <span>[R] SYNC</span>
        </div>
      </div>
    </footer>
  );
}
