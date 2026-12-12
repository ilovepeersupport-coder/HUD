import {
  ALLOWED_GITHUB_USERNAME,
  OPERATOR_DISPLAY_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  type AuthProviderId,
  type AuthSession,
} from './types';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    return null;
  }
  return secret;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function createSessionToken(params?: {
  provider?: AuthProviderId;
  username?: string;
  displayName?: string;
}): Promise<string> {
  const secret = getAuthSecret();
  if (!secret) {
    throw new Error('AUTH_SECRET is not configured (minimum 16 characters required).');
  }

  const now = Math.floor(Date.now() / 1000);
  const username = params?.username ?? ALLOWED_GITHUB_USERNAME;
  const session: AuthSession = {
    sub: `operator:${username}`,
    username,
    displayName: params?.displayName ?? OPERATOR_DISPLAY_NAME,
    provider: params?.provider ?? 'password',
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };

  const payloadBytes = encoder.encode(JSON.stringify(session));
  const payloadPart = toBase64Url(payloadBytes);
  const key = await importHmacKey(secret);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadPart));
  const signaturePart = toBase64Url(new Uint8Array(signatureBuffer));

  return `${payloadPart}.${signaturePart}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<AuthSession | null> {
  if (!token) return null;

  const secret = getAuthSecret();
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadPart, signaturePart] = parts;
  if (!payloadPart || !signaturePart) return null;

  const signatureBytes = fromBase64Url(signaturePart);
  if (!signatureBytes) return null;

  try {
    const key = await importHmacKey(secret);
    const signatureCopy = new Uint8Array(signatureBytes.length);
    signatureCopy.set(signatureBytes);

    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureCopy.buffer,
      encoder.encode(payloadPart),
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(payloadPart);
    if (!payloadBytes) return null;

    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<AuthSession>;
    const now = Math.floor(Date.now() / 1000);

    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.displayName !== 'string' ||
      (parsed.provider !== 'password' && parsed.provider !== 'github') ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    if (parsed.exp <= now) {
      return null;
    }

    // Enforce single-operator access control (works for both password and future GitHub OAuth)
    if (parsed.username.toLowerCase() !== ALLOWED_GITHUB_USERNAME.toLowerCase()) {
      return null;
    }

    return parsed as AuthSession;
  } catch {
    return null;
  }
}

export function getSessionCookieConfig(maxAge = SESSION_TTL_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}
