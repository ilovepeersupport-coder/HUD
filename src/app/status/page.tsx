'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';

type CheckState = 'ok' | 'missing' | 'error';

interface StatusPayload {
  checkedAt: string;
  runtime: {
    nodeEnv: string;
    vercelEnv: string | null;
    region: string | null;
  };
  integrations: Record<
    string,
    Record<string, CheckState | string>
  >;
}

function StateIcon({ state }: { state: string }) {
  if (state === 'ok' || state === 'upstash') {
    return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
  }
  if (state === 'missing' || state === 'ephemeral') {
    return <MinusCircle className="h-4 w-4 text-amber-400" />;
  }
  return <XCircle className="h-4 w-4 text-red-400" />;
}

export default function StatusPage() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        if (res.status === 401) {
          window.location.href = '/login?next=/status';
          return;
        }
        if (!res.ok) {
          if (!cancelled) setError(`Status check failed (${res.status}).`);
          return;
        }
        const payload = (await res.json()) as StatusPayload;
        if (!cancelled) setData(payload);
      } catch {
        if (!cancelled) setError('Unable to reach status API.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="hud-backdrop hud-grid-bg min-h-screen p-6 text-[var(--hud-text)]">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-cyan-400" />
            <h1 className="font-hud-display text-sm font-bold tracking-[0.2em] text-cyan-50 uppercase">
              System self-check
            </h1>
          </div>
          <Link
            href="/"
            className="font-hud-mono flex items-center gap-1.5 rounded-sm border border-cyan-500/35 px-3 py-1.5 text-[10px] tracking-wider text-cyan-200 uppercase hover:border-cyan-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            HUD
          </Link>
        </div>

        <p className="font-hud-mono text-[11px] text-slate-400">
          Connectivity and configuration presence only. Secret values are never shown.
        </p>

        <section className="hud-panel hud-corners rounded-sm p-4">
          {loading && !data ? (
            <p className="font-hud-mono text-xs text-cyan-300">Probing integrations…</p>
          ) : error ? (
            <p className="font-hud-mono text-xs text-red-300">{error}</p>
          ) : data ? (
            <div className="space-y-4 font-hud-mono text-xs">
              <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 sm:grid-cols-3">
                <div>
                  ENV
                  <div className="mt-0.5 text-cyan-100">{data.runtime.nodeEnv}</div>
                </div>
                <div>
                  VERCEL
                  <div className="mt-0.5 text-cyan-100">{data.runtime.vercelEnv ?? '—'}</div>
                </div>
                <div>
                  REGION
                  <div className="mt-0.5 text-cyan-100">{data.runtime.region ?? '—'}</div>
                </div>
              </div>

              {Object.entries(data.integrations).map(([group, checks]) => (
                <div key={group}>
                  <h2 className="mb-2 text-[10px] tracking-[0.18em] text-cyan-500 uppercase">
                    {group}
                  </h2>
                  <ul className="space-y-1.5">
                    {Object.entries(checks).map(([key, state]) => (
                      <li
                        key={key}
                        className="flex items-center justify-between rounded-sm border border-cyan-500/15 bg-[#020a15]/70 px-3 py-2"
                      >
                        <span className="text-cyan-100/90">{key}</span>
                        <span className="flex items-center gap-2 text-[10px] tracking-wider uppercase text-slate-400">
                          <StateIcon state={String(state)} />
                          {String(state)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              <p className="text-[9px] text-slate-500">
                Checked {new Date(data.checkedAt).toLocaleString()}
              </p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
