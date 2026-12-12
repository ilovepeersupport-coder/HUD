'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Command, CornerDownLeft, Search } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { listBots } from '@/lib/bots';
import {
  listPaletteIntents,
  type LocalJarvisAction,
  type LocalJarvisActionType,
} from '@/lib/jarvis/local-commands';
import type { RepoSummary } from '@/lib/github/types';
import type { HudViewMode } from '@/lib/jarvis/local-commands';

export interface PaletteAction {
  id: string;
  label: string;
  group: 'Views' | 'Actions' | 'Repos' | 'Intents' | 'Bots';
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  repos: RepoSummary[];
  onRunIntent: (type: LocalJarvisActionType, query?: string) => void;
  onChangeView: (mode: HudViewMode) => void;
  onOpenRepo: (repo: RepoSummary) => void;
  onSync: () => void;
  onLock: () => void;
  onBrief: () => void;
  onToggleKiosk: () => void;
  onOpenAlerts: () => void;
  onOpenHelp: () => void;
  onMessageBot: (botName: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  repos,
  onRunIntent,
  onChangeView,
  onOpenRepo,
  onSync,
  onLock,
  onBrief,
  onToggleKiosk,
  onOpenAlerts,
  onOpenHelp,
  onMessageBot,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useFocusTrap(open, panelRef, close);

  const actions = useMemo<PaletteAction[]>(() => {
    const views: PaletteAction[] = [
      {
        id: 'view-dashboard',
        label: 'Command Dashboard',
        group: 'Views',
        hint: '1',
        run: () => onChangeView('dashboard'),
      },
      {
        id: 'view-map',
        label: '3D Project Map',
        group: 'Views',
        hint: '2',
        run: () => onChangeView('map3d'),
      },
      {
        id: 'view-deploy',
        label: 'Deployments',
        group: 'Views',
        hint: '3',
        run: () => onChangeView('deployments'),
      },
      {
        id: 'view-timeline',
        label: 'Activity Timeline',
        group: 'Views',
        hint: '4',
        run: () => onChangeView('timeline'),
      },
      {
        id: 'view-alerts',
        label: 'Alerts Drawer',
        group: 'Views',
        hint: '5',
        run: () => onOpenAlerts(),
      },
    ];

    const quick: PaletteAction[] = [
      { id: 'act-sync', label: 'Sync telemetry', group: 'Actions', hint: 'R', run: onSync },
      { id: 'act-brief', label: 'Brief me', group: 'Actions', run: onBrief },
      { id: 'act-kiosk', label: 'Toggle kiosk / TV mode', group: 'Actions', run: onToggleKiosk },
      { id: 'act-help', label: 'Keyboard shortcuts', group: 'Actions', hint: '?', run: onOpenHelp },
      { id: 'act-lock', label: 'Lock HUD', group: 'Actions', run: onLock },
    ];

    const intents: PaletteAction[] = listPaletteIntents().map((intent: LocalJarvisAction) => ({
      id: `intent-${intent.type}`,
      label: intent.label,
      group: 'Intents' as const,
      run: () => onRunIntent(intent.type),
    }));

    const botActions: PaletteAction[] = listBots().map((bot) => ({
      id: `bot-${bot.name}`,
      label: `Message ${bot.name}…`,
      group: 'Bots' as const,
      hint: bot.role,
      run: () => onMessageBot(bot.name),
    }));

    const repoActions: PaletteAction[] = repos.slice(0, 40).map((repo) => ({
      id: `repo-${repo.fullName}`,
      label: repo.fullName,
      group: 'Repos' as const,
      hint: repo.private ? 'PRIVATE' : 'PUBLIC',
      run: () => onOpenRepo(repo),
    }));

    return [...views, ...quick, ...botActions, ...intents, ...repoActions];
  }, [
    onBrief,
    onChangeView,
    onLock,
    onMessageBot,
    onOpenAlerts,
    onOpenHelp,
    onOpenRepo,
    onRunIntent,
    onSync,
    onToggleKiosk,
    repos,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (action) =>
        action.label.toLowerCase().includes(q) ||
        action.group.toLowerCase().includes(q) ||
        (action.hint ?? '').toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setIndex(0);
  }, [open]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setIndex((i) => Math.max(i - 1, 0));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const action = filtered[index];
        if (action) {
          action.run();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, index, onClose, open]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[60] flex items-start justify-center bg-black/55 p-6 pt-[12vh] backdrop-blur-sm">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="hud-panel hud-corners w-full max-w-xl overflow-hidden rounded-sm shadow-[0_0_40px_rgba(0,229,255,0.2)]"
      >
        <div className="flex items-center gap-2 border-b border-cyan-500/25 px-3 py-2.5">
          <Search className="h-4 w-4 text-cyan-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search views, actions, repos, intents…"
            className="font-hud-mono flex-1 bg-transparent text-sm text-cyan-50 outline-none placeholder:text-cyan-700"
            aria-label="Command palette search"
          />
          <kbd className="font-hud-mono hidden items-center gap-1 rounded-sm border border-cyan-500/30 px-1.5 py-0.5 text-[10px] text-cyan-400 sm:inline-flex">
            <Command className="h-3 w-3" />K
          </kbd>
        </div>
        <div className="hud-scroll max-h-[50vh] overflow-y-auto p-2 font-hud-mono">
          {filtered.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-400">No matches.</p>
          ) : (
            filtered.map((action, i) => (
              <button
                key={action.id}
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => {
                  action.run();
                  onClose();
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-left text-xs transition ${
                  i === index
                    ? 'bg-cyan-500/20 text-cyan-50'
                    : 'text-cyan-200/90 hover:bg-cyan-500/10'
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="mr-2 text-[9px] tracking-wider text-cyan-500 uppercase">
                    {action.group}
                  </span>
                  {action.label}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[10px] text-cyan-500">
                  {action.hint}
                  {i === index && <CornerDownLeft className="h-3 w-3" />}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
