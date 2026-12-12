'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { speakJarvis } from '@/hooks/useSpeechRecognition';
import { playSfx } from '@/lib/sfx';
import type { JarvisCommandRecord, JarvisCommandsResponse } from '@/lib/jarvis/types';

function isPendingStatus(status: string): boolean {
  return status === 'sent' || status === 'received';
}

export interface UseJarvisCommandsOptions {
  muted: boolean;
  /** When true (kiosk), use a sane slow interval even when tab is visible. */
  kioskActive?: boolean;
  onStorageChange?: (mode: 'upstash' | 'ephemeral') => void;
}

/**
 * Single shared poller for /api/jarvis/commands.
 * Fast while any command is pending; slow otherwise; pauses when the tab is hidden
 * (kiosk keeps a slow background interval).
 */
export function useJarvisCommands({
  muted,
  kioskActive = false,
  onStorageChange,
}: UseJarvisCommandsOptions) {
  const [commands, setCommands] = useState<JarvisCommandRecord[]>([]);
  const [missions, setMissions] = useState<JarvisCommandRecord[]>([]);
  const [storageMode, setStorageMode] = useState<'upstash' | 'ephemeral'>('ephemeral');
  const [webhookConfigured, setWebhookConfigured] = useState(true);
  const [visible, setVisible] = useState(true);
  const spokenIdsRef = useRef<Set<string>>(new Set());

  const hasPending = useMemo(
    () => commands.some((cmd) => isPendingStatus(cmd.status)),
    [commands],
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/jarvis/commands', { cache: 'no-store' });
      if (!res.ok) return;
      const payload = (await res.json()) as JarvisCommandsResponse;
      setCommands(payload.commands);
      setMissions(payload.missions ?? []);
      setStorageMode(payload.storage);
      onStorageChange?.(payload.storage);
      setWebhookConfigured(payload.webhookConfigured);

      for (const cmd of payload.commands) {
        // Local replies were already spoken at submit time — never re-SFX on poll.
        if (cmd.status === 'local') continue;
        const speakable =
          (cmd.status === 'answered' || cmd.status === 'handed_off' || cmd.status === 'error') &&
          Boolean(cmd.message || cmd.status === 'error');
        if (!speakable) continue;
        const key = `${cmd.commandId}:${cmd.status}`;
        if (spokenIdsRef.current.has(key)) continue;
        spokenIdsRef.current.add(key);
        if (cmd.message) {
          const botName = cmd.bot || cmd.targetBot;
          const spoken =
            botName && cmd.status !== 'error' ? `${botName} says: ${cmd.message}` : cmd.message;
          speakJarvis(spoken, muted);
        }
        if (cmd.status === 'answered' || cmd.status === 'handed_off') playSfx('success');
        else if (cmd.status === 'error') playSfx('error');
      }
    } catch {
      // keep last
    }
  }, [muted, onStorageChange]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    // Hidden tab: pause unless kiosk (slow keep-alive)
    if (!visible && !kioskActive) return;

    const intervalMs = !visible && kioskActive
      ? 60_000
      : hasPending
        ? 3_000
        : kioskActive
          ? 30_000
          : 30_000;

    const timer = window.setInterval(() => {
      void refresh();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasPending, kioskActive, refresh, visible]);

  const upsertCommand = useCallback((record: JarvisCommandRecord) => {
    setCommands((prev) => {
      const without = prev.filter((item) => item.commandId !== record.commandId);
      return [record, ...without].slice(0, 40);
    });
    if (record.missionTitle || record.missionStatus || record.targetBot || record.bot) {
      setMissions((prev) => {
        const without = prev.filter((item) => item.commandId !== record.commandId);
        return [record, ...without].slice(0, 40);
      });
    }
  }, []);

  return {
    commands,
    missions,
    storageMode,
    webhookConfigured,
    hasPending,
    refresh,
    upsertCommand,
    setStorageMode,
  };
}
