import { createHmac, timingSafeEqual } from 'crypto';

/** Same shape the OAuth service accepts for a VoltFlow user id. */
export const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const DEFAULT_TOKEN_TTL_SECONDS = 3600;
export const MAX_TOKEN_TTL_SECONDS = 30 * 24 * 3600;

const CLOCK_SKEW_SECONDS = 30;

export type TokenFailure =
  | 'malformed'
  | 'unsupported_alg'
  | 'bad_signature'
  | 'expired'
  | 'not_yet_valid'
  | 'missing_exp'
  | 'invalid_subject'
  | 'invalid_issuer';

export type TokenVerification = { ok: true; userId: string; expiresAt: number } | { ok: false; reason: TokenFailure };

function b64urlJson(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function sign(input: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(input).digest();
}

/** Issue an HS256 access token. Used by the dev CLI and tests; the API itself only verifies. */
export function signAccessToken(
  input: { userId: string; ttlSeconds?: number; issuer?: string | null },
  secret: string,
  nowMs: number = Date.now(),
): string {
  if (!USER_ID_PATTERN.test(input.userId)) throw new Error('invalid_user_id');
  const ttl = input.ttlSeconds ?? DEFAULT_TOKEN_TTL_SECONDS;
  if (!Number.isInteger(ttl) || ttl <= 0 || ttl > MAX_TOKEN_TTL_SECONDS) throw new Error('invalid_ttl');
  const iat = Math.floor(nowMs / 1000);
  const payload: Record<string, unknown> = { sub: input.userId, iat, exp: iat + ttl };
  if (input.issuer) payload.iss = input.issuer;
  const head = `${b64urlJson({ alg: 'HS256', typ: 'JWT' })}.${b64urlJson(payload)}`;
  return `${head}.${sign(head, secret).toString('base64url')}`;
}

/**
 * Verify an HS256 token. The algorithm is pinned (never taken from the token),
 * the signature is compared in constant time, and `exp` is mandatory.
 */
export function verifyAccessToken(
  token: string,
  config: { secret: string; issuer: string | null },
  nowMs: number = Date.now(),
): TokenVerification {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
    return { ok: false, reason: 'malformed' };
  }
  const [head, body, sig] = parts;

  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (!isRecord(header) || !isRecord(payload)) return { ok: false, reason: 'malformed' };
  if (header.alg !== 'HS256') return { ok: false, reason: 'unsupported_alg' };

  const expected = sign(`${head}.${body}`, config.secret);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'bad_signature' };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return { ok: false, reason: 'missing_exp' };
  if (payload.exp + CLOCK_SKEW_SECONDS <= nowSec) return { ok: false, reason: 'expired' };
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SECONDS > nowSec) {
    return { ok: false, reason: 'not_yet_valid' };
  }
  if (config.issuer && payload.iss !== config.issuer) return { ok: false, reason: 'invalid_issuer' };
  if (typeof payload.sub !== 'string' || !USER_ID_PATTERN.test(payload.sub)) {
    return { ok: false, reason: 'invalid_subject' };
  }
  return { ok: true, userId: payload.sub, expiresAt: payload.exp };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
