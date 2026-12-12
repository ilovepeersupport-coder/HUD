/**
 * HUD sci-fi UI sound effects — synthesized with the Web Audio API only.
 * No audio files, no network loads. AudioContext is created on first gesture.
 */

export type SfxKind =
  | 'click'
  | 'hover'
  | 'open'
  | 'close'
  | 'confirm'
  | 'listenOn'
  | 'listenOff'
  | 'success'
  | 'error'
  | 'bootWhoosh'
  | 'bootPower'
  | 'alertKlaxon';

const STORAGE_ENABLED = 'hud_sfx_enabled_v1';
const STORAGE_VOLUME = 'hud_sfx_volume_v1';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let masterVolume = 0.45;
let unlocked = false;
let lastHoverAt = 0;
let reducedMotionQuiet = false;

/** Test / Playwright instrumentation — never plays audio by itself. */
const sfxCallLog: SfxKind[] = [];
let sfxLogging = false;

export function __enableSfxCallLog(enabled = true): void {
  sfxLogging = enabled;
  if (enabled) sfxCallLog.length = 0;
}

export function __getSfxCallLog(): readonly SfxKind[] {
  return sfxCallLog;
}

export function __resetSfxCallLog(): void {
  sfxCallLog.length = 0;
}

export function __setSfxUnlockedForTests(next: boolean): void {
  unlocked = next;
}

function now(): number {
  return ctx?.currentTime ?? 0;
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = effectiveVolume();
  master.connect(ctx.destination);
  return ctx;
}

function effectiveVolume(): number {
  if (!enabled) return 0;
  const base = Math.max(0, Math.min(1, masterVolume));
  return reducedMotionQuiet ? base * 0.35 : base;
}

function applyMasterGain() {
  if (master && ctx) {
    master.gain.setTargetAtTime(effectiveVolume(), ctx.currentTime, 0.02);
  }
}

function envGain(
  audio: AudioContext,
  peak: number,
  attack: number,
  release: number,
  start = now(),
): GainNode {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + attack + release);
  if (master) g.connect(master);
  return g;
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  peak = 0.12,
  attack = 0.008,
): void {
  const audio = ensureContext();
  if (!audio || !unlocked || effectiveVolume() <= 0) return;
  const t0 = audio.currentTime;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  const g = envGain(audio, peak, attack, Math.max(0.02, duration - attack), t0);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function noiseBurst(duration: number, peak = 0.08, filterFreq = 1800): void {
  const audio = ensureContext();
  if (!audio || !unlocked || effectiveVolume() <= 0) return;
  const t0 = audio.currentTime;
  const frames = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, frames, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const g = envGain(audio, peak, 0.005, duration * 0.9, t0);
  src.connect(filter);
  filter.connect(g);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

export function unlockSfx(): void {
  const audio = ensureContext();
  if (!audio) return;
  unlocked = true;
  if (audio.state === 'suspended') {
    void audio.resume();
  }
  applyMasterGain();
}

export function isSfxEnabled(): boolean {
  return enabled;
}

export function getSfxVolume(): number {
  return masterVolume;
}

export function setSfxEnabled(next: boolean): void {
  enabled = next;
  try {
    localStorage.setItem(STORAGE_ENABLED, next ? '1' : '0');
  } catch {
    // ignore
  }
  applyMasterGain();
  if (!next) stopAlertKlaxon();
}

export function setSfxVolume(next: number): void {
  masterVolume = Math.max(0, Math.min(1, next));
  try {
    localStorage.setItem(STORAGE_VOLUME, String(masterVolume));
  } catch {
    // ignore
  }
  applyMasterGain();
}

export function loadSfxPrefs(): { enabled: boolean; volume: number } {
  try {
    const e = localStorage.getItem(STORAGE_ENABLED);
    if (e === '0') enabled = false;
    if (e === '1') enabled = true;
    const v = localStorage.getItem(STORAGE_VOLUME);
    if (v != null) {
      const parsed = Number(v);
      if (Number.isFinite(parsed)) masterVolume = Math.max(0, Math.min(1, parsed));
    }
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia) {
    reducedMotionQuiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  applyMasterGain();
  return { enabled, volume: masterVolume };
}

export function setReducedMotionQuiet(quiet: boolean): void {
  reducedMotionQuiet = quiet;
  applyMasterGain();
}

export function playSfx(kind: SfxKind): void {
  if (sfxLogging) sfxCallLog.push(kind);
  if (!unlocked) return;
  const audio = ensureContext();
  if (!audio || effectiveVolume() <= 0) return;
  if (audio.state === 'suspended') void audio.resume();

  switch (kind) {
    case 'click':
      tone(880, 0.06, 'triangle', 0.09);
      tone(1320, 0.045, 'sine', 0.05);
      break;
    case 'hover': {
      const t = performance.now();
      if (t - lastHoverAt < 80) return;
      lastHoverAt = t;
      tone(640, 0.035, 'sine', 0.025);
      break;
    }
    case 'open':
      tone(420, 0.08, 'sine', 0.07);
      tone(640, 0.1, 'triangle', 0.06);
      tone(960, 0.12, 'sine', 0.05);
      break;
    case 'close':
      tone(720, 0.08, 'sine', 0.06);
      tone(480, 0.1, 'triangle', 0.05);
      tone(320, 0.12, 'sine', 0.04);
      break;
    case 'confirm':
      tone(523, 0.07, 'triangle', 0.08);
      tone(784, 0.1, 'sine', 0.07);
      break;
    case 'listenOn':
      tone(990, 0.07, 'sine', 0.08);
      break;
    case 'listenOff':
      tone(990, 0.05, 'sine', 0.07);
      setTimeout(() => tone(740, 0.05, 'sine', 0.06), 70);
      break;
    case 'success':
      tone(523, 0.08, 'triangle', 0.08);
      tone(659, 0.09, 'sine', 0.07);
      tone(784, 0.12, 'triangle', 0.08);
      break;
    case 'error':
      tone(180, 0.12, 'sawtooth', 0.07);
      noiseBurst(0.1, 0.05, 400);
      break;
    case 'bootWhoosh':
      noiseBurst(0.22, 0.07, 900);
      tone(120, 0.2, 'sine', 0.05);
      break;
    case 'bootPower': {
      const t0 = audio.currentTime;
      const osc = audio.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(90, t0);
      osc.frequency.exponentialRampToValueAtTime(720, t0 + 0.28);
      const g = envGain(audio, 0.07, 0.02, 0.26, t0);
      osc.connect(g);
      osc.start(t0);
      osc.stop(t0 + 0.3);
      break;
    }
    case 'alertKlaxon':
      // Single pulse only — never loop on a timer (ambient must stay silent)
      tone(440, 0.12, 'square', 0.06);
      tone(330, 0.14, 'square', 0.05);
      break;
    default:
      break;
  }
}

/**
 * Play a one-shot red-alert cue. Loops were removed: a persistent critical
 * alert must not beep every ~1s in the background.
 */
export function startAlertKlaxon(): void {
  if (!unlocked || !enabled) return;
  playSfx('alertKlaxon');
}

/** @deprecated No-op kept for call-site compatibility; looping klaxon is gone. */
export function stopAlertKlaxon(): void {
  // intentionally empty
}

function isInteractiveTarget(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest('button, [role="button"], a[href], summary, input[type="submit"]');
  return el instanceof HTMLElement ? el : null;
}

/** Install one-time unlock on first pointer/key gesture + delegated button click/hover SFX. */
export function installSfxGestureUnlock(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  loadSfxPrefs();
  // Expose instrumentation for Playwright silent-idle checks (no secrets).
  (window as unknown as { __hudSfx?: unknown }).__hudSfx = {
    enableLog: __enableSfxCallLog,
    getLog: __getSfxCallLog,
    resetLog: __resetSfxCallLog,
  };
  const unlock = () => unlockSfx();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  const onClickCapture = (event: MouseEvent) => {
    const el = isInteractiveTarget(event.target);
    if (!el || el.dataset.sfx === 'off' || el.hasAttribute('disabled')) return;
    // HudButton / explicit handlers may set data-sfx-played to avoid double blip
    if (el.dataset.sfxPlayed === '1') {
      delete el.dataset.sfxPlayed;
      return;
    }
    const kind = el.dataset.sfx;
    if (kind === 'confirm') playSfx('confirm');
    else if (kind === 'open') playSfx('open');
    else if (kind === 'close') playSfx('close');
    else playSfx('click');
  };

  const onEnterCapture = (event: MouseEvent) => {
    const el = isInteractiveTarget(event.target);
    if (!el || el.dataset.sfx === 'off' || el.hasAttribute('disabled')) return;
    playSfx('hover');
  };

  document.addEventListener('click', onClickCapture, true);
  document.addEventListener('mouseover', onEnterCapture, true);

  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    document.removeEventListener('click', onClickCapture, true);
    document.removeEventListener('mouseover', onEnterCapture, true);
  };
}
