/** Read `sub` from an id_token payload without verifying the signature or calling JWKS. */
export function readJwtSub(idToken: string): string | null {
  const parts = idToken.split('.');
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(json) as { sub?: unknown };
    if (typeof payload.sub !== 'string') return null;
    const sub = payload.sub.trim();
    if (!sub || sub.length > 256) return null;
    return sub;
  } catch {
    return null;
  }
}
