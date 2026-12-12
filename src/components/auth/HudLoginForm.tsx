'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ShieldAlert, ShieldCheck, Fingerprint, Github } from 'lucide-react';
import { ALLOWED_GITHUB_USERNAME, OPERATOR_DISPLAY_NAME } from '@/lib/auth/types';

interface HudLoginFormProps {
  nextPath: string;
  githubOAuthEnabled: boolean;
}

export function HudLoginForm({ nextPath, githubOAuthEnabled }: HudLoginFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [granted, setGranted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setError(data.error ?? 'ACCESS DENIED // VERIFICATION FAILED');
        setSubmitting(false);
        return;
      }

      setGranted(true);
      const safeTarget =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
      router.replace(safeTarget);
      router.refresh();
    } catch {
      setError('UPLINK ERROR // UNABLE TO REACH AUTHENTICATION ENDPOINT');
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden hud-grid-bg p-6">
      {/* Ambient holographic rings behind login console */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        <div className="relative h-[680px] w-[680px] opacity-35">
          <svg viewBox="0 0 600 600" className="h-full w-full">
            <circle
              cx="300"
              cy="300"
              r="280"
              fill="none"
              stroke="rgba(0, 229, 255, 0.25)"
              strokeWidth="1"
              strokeDasharray="10 8"
              className="origin-center animate-hud-spin-slow"
            />
            <circle
              cx="300"
              cy="300"
              r="228"
              fill="none"
              stroke="rgba(56, 189, 248, 0.22)"
              strokeWidth="1.5"
              strokeDasharray="48 16 8 16"
              className="origin-center animate-hud-spin-reverse"
            />
            <circle
              cx="300"
              cy="300"
              r="172"
              fill="none"
              stroke="rgba(0, 229, 255, 0.16)"
              strokeWidth="1"
            />
          </svg>
        </div>
      </div>

      {/* Horizontal subtle holographic scan bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent animate-hud-sweep"
        aria-hidden="true"
      />

      <section className="hud-panel hud-corners relative z-10 w-full max-w-md rounded-sm p-8">
        {/* Top telemetry header */}
        <div className="mb-6 flex items-center justify-between border-b border-cyan-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-500/10 shadow-[0_0_20px_rgba(0,229,255,0.28)]">
              {granted ? (
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
              ) : (
                <Fingerprint className="h-5 w-5 text-cyan-300 animate-hud-pulse" />
              )}
            </div>
            <div>
              <p className="font-hud-mono text-[10px] tracking-[0.26em] text-cyan-400/80 uppercase">
                TABLETRX LABS // SECURITY GATE
              </p>
              <h1 className="font-hud-display text-lg font-semibold text-cyan-100 hud-glow-cyan">
                HUD COMMAND ACCESS
              </h1>
            </div>
          </div>
          <span className="font-hud-mono rounded-sm border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] tracking-widest text-cyan-300">
            MK-I
          </span>
        </div>

        {/* Operator identity block */}
        <div className="mb-6 rounded-sm border border-cyan-500/20 bg-[#020a15]/80 p-3.5 font-hud-mono text-xs">
          <div className="flex items-center justify-between text-cyan-300/80">
            <span className="text-[10px] tracking-[0.2em] text-cyan-500/80 uppercase">
              AUTHORIZED OPERATOR
            </span>
            <span className="flex items-center gap-1.5 text-[10px] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
              SINGLE-USER LOCK
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-sm font-semibold text-cyan-100">{OPERATOR_DISPLAY_NAME}</span>
            <span className="text-[11px] text-cyan-400/90">@{ALLOWED_GITHUB_USERNAME}</span>
          </div>
          <p className="mt-1 text-[10px] text-slate-400">
            TabletRx Labs · Tabwyn Behavioral Health EHR
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={ALLOWED_GITHUB_USERNAME}
            readOnly
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
          <div>
            <label
              htmlFor="hud-passphrase"
              className="mb-1.5 flex items-center justify-between font-hud-mono text-[11px] tracking-[0.18em] text-cyan-300/90 uppercase"
            >
              <span>OPERATOR PASSPHRASE</span>
              <span className="text-[10px] text-cyan-500/75">HMAC-SHA256 SESSION</span>
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-cyan-400/70" />
              <input
                id="hud-passphrase"
                name="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter HUD_PASSWORD..."
                disabled={submitting || granted}
                className="font-hud-mono w-full rounded-sm border border-cyan-500/35 bg-[#020914]/90 py-3 pr-4 pl-10 text-sm text-cyan-100 placeholder-cyan-700/80 shadow-[inset_0_0_16px_rgba(0,229,255,0.06)] outline-none transition focus:border-cyan-300 focus:shadow-[0_0_18px_rgba(0,229,255,0.22),inset_0_0_16px_rgba(0,229,255,0.1)] disabled:opacity-50"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-sm border border-red-500/45 bg-red-950/40 px-3.5 py-2.5 font-hud-mono text-xs text-red-200 shadow-[0_0_16px_rgba(239,68,68,0.18)]"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {granted && (
            <div className="flex items-center gap-2.5 rounded-sm border border-emerald-400/50 bg-emerald-950/40 px-3.5 py-2.5 font-hud-mono text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>IDENTITY VERIFIED // INITIALIZING HUD MATRIX...</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || granted}
            className="font-hud-display group relative flex w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-sm border border-cyan-400/70 bg-cyan-500/15 px-4 py-3 text-xs font-semibold tracking-[0.2em] text-cyan-100 uppercase shadow-[0_0_24px_rgba(0,229,255,0.2)] transition hover:border-cyan-300 hover:bg-cyan-400/25 hover:shadow-[0_0_32px_rgba(0,229,255,0.38)] focus:outline-none focus:ring-2 focus:ring-cyan-400/60 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>
              {granted
                ? 'CLEARANCE GRANTED'
                : submitting
                  ? 'VERIFYING CLEARANCE...'
                  : 'INITIALIZE COMMAND CENTER'}
            </span>
          </button>
        </form>

        {/* Future GitHub OAuth slot */}
        <div className="mt-6 border-t border-cyan-500/15 pt-4">
          <div className="flex items-center justify-between font-hud-mono text-[10px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Github className="h-3.5 w-3.5 text-cyan-500/60" />
              GITHUB OAUTH ({ALLOWED_GITHUB_USERNAME})
            </span>
            <span className="rounded-sm border border-cyan-500/25 bg-cyan-950/40 px-1.5 py-0.5 text-[9px] tracking-wider text-cyan-400/80 uppercase">
              {githubOAuthEnabled ? 'CONFIGURED' : 'MILESTONE 2 READY'}
            </span>
          </div>
          <p className="mt-2 font-hud-mono text-[10px] leading-relaxed text-slate-500">
            Session protected via httpOnly, SameSite=Lax, HMAC-SHA256 signed cookies enforced in
            edge middleware across all views and API routes.
          </p>
        </div>
      </section>
    </main>
  );
}
