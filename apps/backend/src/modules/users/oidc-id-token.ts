import { verify } from 'node:crypto';
import { parseCompactJws } from './compact-jws';
import type { OidcJwks } from './oidc-jwks';

const CLOCK_SKEW = 30;

export type IdTokenClaims = Record<string, unknown> & { sub: string };

/**
 * RS256 signature against the provider's JWKS, then iss, aud, exp, iat and nbf.
 * Null means the token is not acceptable; a throw from the key lookup means the provider could not be asked.
 */
export async function verifyIdToken(
  token: string, keys: OidcJwks, issuers: string[], clientIds: string[],
  /** Google service account tokens name the account itself in `azp`, not a client; the caller checks the account. */
  { anyAuthorizedParty = false } = {},
): Promise<IdTokenClaims | null> {
  let jws: ReturnType<typeof parseCompactJws>;
  try {
    jws = parseCompactJws(token);
  } catch {
    return null;
  }
  const { header, claims, signed, signature } = jws;
  if (clientIds.length === 0 || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null;
  const key = await keys.keyFor(header.kid);
  if (!key || !verify('RSA-SHA256', signed, key, signature)) return null;
  return validClaims(claims, issuers, clientIds, anyAuthorizedParty) ? claims : null;
}

function validClaims(
  claims: Record<string, unknown>, issuers: string[], clientIds: string[], anyAuthorizedParty: boolean,
): claims is IdTokenClaims {
  const { iss, aud, azp, exp, iat, nbf, sub } = claims;
  const now = Math.floor(Date.now() / 1_000);
  if (typeof iss !== 'string' || !issuers.includes(iss) || typeof sub !== 'string' || sub.length === 0
    || sub.length > 255 || /[\u0000-\u001f\u007f]/.test(sub)) return false;
  const audiences = Array.isArray(aud) ? aud : [aud];
  if (!audiences.length || !audiences.every((id) => typeof id === 'string' && clientIds.includes(id))) return false;
  if (audiences.length > 1 || (azp !== undefined && !anyAuthorizedParty)) {
    if (typeof azp !== 'string' || !clientIds.includes(azp)) return false;
  }
  return typeof exp === 'number' && Number.isSafeInteger(exp) && exp > now - CLOCK_SKEW
    && typeof iat === 'number' && Number.isSafeInteger(iat) && iat >= 0 && iat < exp && iat <= now + CLOCK_SKEW
    && (nbf === undefined || (typeof nbf === 'number' && Number.isSafeInteger(nbf) && nbf <= now + CLOCK_SKEW));
}
