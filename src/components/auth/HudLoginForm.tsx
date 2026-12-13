'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  AudioLines,
  Clock3,
  Eye,
  EyeOff,
  Fingerprint,
  Github,
  LoaderCircle,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ALLOWED_GITHUB_USERNAME, OPERATOR_DISPLAY_NAME } from '@/lib/auth/types';
import { HudBrand } from '../hud/HudBrand';
import { OrbitalDisplay } from './OrbitalDisplay';
import styles from './access.module.css';

function UtcClock() {
  const [clock, setClock] = useState('--:--:--');
  useEffect(() => {
    const tick = () => setClock(new Date().toISOString().slice(11, 19));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className={styles.clock}>
      <Clock3 size={15} />
      {clock} UTC
    </span>
  );
}

function ConnectionStatus() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return (
    <span role="status" className={styles.online} data-online={online}>
      {online ? 'System online' : 'Offline'}
    </span>
  );
}

interface HudLoginFormProps {
  nextPath: string;
  githubOAuthEnabled: boolean;
}

export function HudLoginForm({ nextPath, githubOAuthEnabled }: HudLoginFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [granted, setGranted] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches && document.activeElement === document.body) {
      field.current?.focus({ preventScroll: true });
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setVisible(false);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setError(data.error ?? 'Access denied. Check your passphrase.');
        setSubmitting(false);
        return;
      }
      setGranted(true);
      const safeTarget = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
      router.replace(safeTarget);
      router.refresh();
    } catch {
      setError('Unable to reach the authentication service. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <main className={`${styles.page} hud-scroll`}>
      <header className={`${styles.rail} font-hud-mono`}>
        <HudBrand />
        <span className={styles.lab}>TabletRx Labs</span>
        <ConnectionStatus />
        <UtcClock />
      </header>

      <div className={styles.console}>
        <OrbitalDisplay />
        <section className={styles.panel} aria-labelledby="access-title">
          <div className={`${styles.kicker} font-hud-mono`}>
            <Fingerprint size={22} /> Secure access
            <i aria-hidden="true" />
          </div>
          <h1 id="access-title">Command Center</h1>
          <div className={styles.identity}>
            <span className={styles.avatar} aria-hidden="true">
              {OPERATOR_DISPLAY_NAME.split(' ')
                .map((part) => part[0])
                .join('')}
            </span>
            <div>
              <strong>{OPERATOR_DISPLAY_NAME}</strong>
              <span className="font-hud-mono">
                <Github size={14} /> @{ALLOWED_GITHUB_USERNAME}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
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
            <label className="font-hud-mono" htmlFor="hud-passphrase">
              Operator passphrase
            </label>
            <div className={styles.field}>
              <LockKeyhole size={18} />
              <input
                ref={field}
                id="hud-passphrase"
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Enter passphrase"
                disabled={submitting}
                aria-invalid={!!error}
                aria-describedby={error ? 'access-error' : undefined}
              />
              <button
                type="button"
                aria-label={visible ? 'Hide passphrase' : 'Show passphrase'}
                disabled={submitting}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {error && (
              <p role="alert" id="access-error" className={styles.error}>
                <ShieldAlert size={17} />
                {error}
              </p>
            )}
            <button type="submit" disabled={submitting} className={styles.launch}>
              {granted ? 'Access granted' : submitting ? 'Verifying' : 'Unlock HUD'}
              {submitting ? (
                <LoaderCircle className="animate-spin" size={19} />
              ) : (
                <ArrowRight size={20} />
              )}
            </button>
          </form>

          <div className={`${styles.session} font-hud-mono`}>
            <ShieldCheck size={15} /> HMAC-SHA256 signed session
          </div>
        </section>
      </div>

      <footer className={`${styles.rail} font-hud-mono`}>
        <AudioLines size={19} /> J.A.R.V.I.S. <span className={styles.version}>Core v4.2</span>
        <span className={styles.rule} />
        {githubOAuthEnabled && <span className={styles.oauth}>GitHub OAuth configured</span>}
        <span>HUD MK-IV</span>
        <i aria-hidden="true" />
      </footer>
    </main>
  );
}
