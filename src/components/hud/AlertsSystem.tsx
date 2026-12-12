'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bell, Check, Siren, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { formatRelativeTime } from '@/lib/format';
import type { AlertsResponse, HudAlert } from '@/lib/hud/types';
import { speakJarvis } from '@/hooks/useSpeechRecognition';
import { startAlertKlaxon, stopAlertKlaxon } from '@/lib/sfx';

interface AlertsSystemProps {
  muted: boolean;
  refreshKey: number;
  /** When true, hit /api/alerts?force=1 (manual sync only). */
  forceRefresh?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onActiveCountChange?: (count: number) => void;
}

export function AlertsSystem({
  muted,
  refreshKey,
  forceRefresh = false,
  open,
  onOpenChange,
  onActiveCountChange,
}: AlertsSystemProps) {
  const [data, setData] = useState<AlertsResponse | null>(null);
  const announcedRef = useRef<Set<string>>(new Set());
  const recoveredRef = useRef<Set<string>>(new Set());
  const containerRef = useRef<HTMLElement | null>(null);
  const closeDrawer = useCallback(() => onOpenChange(false), [onOpenChange]);
  useFocusTrap(open, containerRef, closeDrawer);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          forceRefresh ? '/api/alerts?force=1' : '/api/alerts',
          { cache: 'no-store' },
        );
        if (!res.ok) return;
        const payload = (await res.json()) as AlertsResponse;
        if (cancelled) return;
        setData(payload);
        onActiveCountChange?.(payload.activeCount);

        for (const alert of payload.alerts) {
          if (alert.active && !alert.acknowledged) {
            const key = `a:${alert.entityKey}:${alert.createdAt}`;
            if (!announcedRef.current.has(key)) {
              announcedRef.current.add(key);
              speakJarvis(alert.spoken, muted);
            }
          } else if (!alert.active && alert.recoveredAt) {
            const key = `r:${alert.entityKey}:${alert.recoveredAt}`;
            if (!recoveredRef.current.has(key)) {
              recoveredRef.current.add(key);
              speakJarvis(`${alert.title.replace(/^Alert:\s*/i, '')} has recovered.`, muted);
            }
          }
        }
      } catch {
        // keep last
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey, forceRefresh, muted, onActiveCountChange]);

  const active = useMemo(
    () => (data?.alerts ?? []).filter((a) => a.active && !a.acknowledged),
    [data],
  );
  const hasCritical = active.some((a) => a.severity === 'critical');

  useEffect(() => {
    if (hasCritical && active.length > 0) {
      startAlertKlaxon();
      return () => stopAlertKlaxon();
    }
    stopAlertKlaxon();
    return undefined;
  }, [active.length, hasCritical]);

  async function acknowledge(alert: HudAlert) {
    await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alertId: alert.entityKey }),
    });
    const res = await fetch('/api/alerts', { cache: 'no-store' });
    if (res.ok) {
      const payload = (await res.json()) as AlertsResponse;
      setData(payload);
      onActiveCountChange?.(payload.activeCount);
    }
  }

  return (
    <>
      {active.length > 0 && (
        <div
          className={`pointer-events-none fixed inset-0 z-[45] ${
            hasCritical ? 'animate-pulse' : ''
          }`}
          style={{
            boxShadow: hasCritical
              ? 'inset 0 0 0 3px rgba(239,68,68,0.55), inset 0 0 80px rgba(239,68,68,0.18)'
              : 'inset 0 0 0 2px rgba(245,158,11,0.35)',
          }}
          aria-hidden="true"
        />
      )}

      {open && (
        <>
          <button
            type="button"
            aria-label="Dismiss alerts backdrop"
            className="absolute inset-0 z-[48] cursor-default bg-black/35 backdrop-blur-[1px]"
            onClick={() => onOpenChange(false)}
          />
          <aside
            ref={containerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Red alerts"
            className="hud-panel hud-corners absolute top-16 left-1/2 z-[50] flex max-h-[min(70vh,640px)] w-[min(420px,92vw)] -translate-x-1/2 flex-col overflow-hidden rounded-sm shadow-[0_0_28px_rgba(239,68,68,0.2)] sm:left-auto sm:right-3 sm:translate-x-0"
          >
            <div className="flex items-center justify-between border-b border-red-500/30 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Siren className="h-4 w-4 text-red-400" />
                <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
                  RED ALERTS
                </h3>
                <span className="font-hud-mono rounded-sm border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 text-[9px] text-red-200">
                  {data?.activeCount ?? 0}
                </span>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close alerts"
                className="cursor-pointer rounded-sm border border-cyan-500/30 p-1 text-cyan-300 hover:text-cyan-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="hud-scroll flex-1 space-y-2 overflow-y-auto p-3 font-hud-mono">
              {(data?.alerts ?? []).length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">No alerts recorded.</div>
              ) : (
                (data?.alerts ?? []).map((alert) => (
                  <div
                    key={`${alert.entityKey}-${alert.createdAt}`}
                    className={`rounded-sm border p-2.5 ${
                      alert.active
                        ? 'border-red-500/40 bg-red-950/30'
                        : 'border-cyan-500/15 bg-[#020812]/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-cyan-50">{alert.title}</p>
                        <p className="mt-1 text-[10px] text-slate-400">{alert.detail}</p>
                        <p className="mt-1 text-[9px] text-slate-500">
                          {alert.source.toUpperCase()} · {formatRelativeTime(alert.createdAt)}
                          {alert.recoveredAt
                            ? ` · recovered ${formatRelativeTime(alert.recoveredAt)}`
                            : ''}
                        </p>
                      </div>
                      {alert.active && !alert.acknowledged && (
                        <button
                          type="button"
                          onClick={() => void acknowledge(alert)}
                          className="shrink-0 cursor-pointer rounded-sm border border-cyan-400/40 bg-cyan-500/10 p-1 text-cyan-200 hover:bg-cyan-400/20"
                          title="Acknowledge"
                          aria-label={`Acknowledge ${alert.title}`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}

export function AlertsChip({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  if (count <= 0) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="hidden items-center gap-1 rounded-sm border border-cyan-500/25 bg-cyan-950/40 px-2 py-1 text-[10px] tracking-wider text-cyan-400/80 uppercase xl:flex"
        title="Open alerts"
        aria-label="Open alerts"
      >
        <Bell className="h-3 w-3" />
        <span>0</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 rounded-sm border border-red-500/50 bg-red-500/15 px-2 py-1 text-[10px] tracking-wider text-red-200 uppercase shadow-[0_0_12px_rgba(239,68,68,0.25)]"
      title="Open alerts drawer"
      aria-label={`Open alerts, ${count} active`}
    >
      <AlertTriangle className="h-3 w-3" />
      <span>{count}</span>
    </button>
  );
}
