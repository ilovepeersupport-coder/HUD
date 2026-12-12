import 'server-only';
import { getAuthSecret } from './session';

const encoder = new TextEncoder();

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(digest);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function verifyHudPassword(
  candidate: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const expected = process.env.HUD_PASSWORD;
  if (!expected || expected.length === 0) {
    return {
      ok: false,
      error: 'HUD_PASSWORD is not configured on the server.',
      status: 503,
    };
  }

  if (!getAuthSecret()) {
    return {
      ok: false,
      error: 'AUTH_SECRET is not configured (must be at least 16 characters).',
      status: 503,
    };
  }

  if (!candidate || candidate.length === 0) {
    return {
      ok: false,
      error: 'Passphrase is required.',
      status: 400,
    };
  }

  // Hash both values before constant-time comparison so length differences never leak timing
  const [candidateHash, expectedHash] = await Promise.all([sha256(candidate), sha256(expected)]);
  if (!constantTimeEqual(candidateHash, expectedHash)) {
    return {
      ok: false,
      error: 'ACCESS DENIED // INVALID AUTHORIZATION PASSPHRASE',
      status: 401,
    };
  }

  return { ok: true };
}
