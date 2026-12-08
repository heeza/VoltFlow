import { createPublicKey, type KeyObject } from 'node:crypto';
import { record, requestJson, type ProviderHttpTransport } from './provider-http';

interface KeySet {
  keys: Map<string, KeyObject>;
  expiresAt: number;
}

export class OidcJwks {
  private cached?: KeySet;
  private pending?: Promise<KeySet>;
  /** An unknown kid refetches at most once a minute, so anyone cannot make us hammer the provider. */
  private lastMissRefetch = 0;

  constructor(private readonly url: string, private readonly http: ProviderHttpTransport) {}

  async keyFor(kid: string): Promise<KeyObject | undefined> {
    const set = this.cached && this.cached.expiresAt > Date.now() ? this.cached : await this.load();
    const known = set.keys.get(kid);
    if (known) return known;
    if (this.pending) return (await this.pending).keys.get(kid);
    if (this.cached !== set) return this.cached?.keys.get(kid);
    if (Date.now() - this.lastMissRefetch < 60_000) return undefined;
    this.lastMissRefetch = Date.now();
    return (await this.load()).keys.get(kid);
  }

  private load(): Promise<KeySet> {
    this.pending ??= this.fetchKeys().finally(() => { this.pending = undefined; });
    return this.pending;
  }

  private async fetchKeys(): Promise<KeySet> {
    const { data, headers } = await requestJson(this.http, { url: this.url, method: 'GET', headers: {} });
    if (!Array.isArray(data.keys)) throw new Error('invalid_jwks');
    const keys = new Map<string, KeyObject>();
    for (const entry of data.keys) {
      const jwk = record(entry);
      if (!isSigningKey(jwk)) continue;
      const key = createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' });
      if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048 || keys.has(jwk.kid)) {
        throw new Error('invalid_jwk');
      }
      keys.set(jwk.kid, key);
    }
    this.cached = { keys, expiresAt: Date.now() + freshFor(headers) };
    return this.cached;
  }
}

function isSigningKey(jwk: Record<string, unknown>): jwk is Record<'kid' | 'n' | 'e', string> {
  return jwk.kty === 'RSA' && (!('use' in jwk) || jwk.use === 'sig')
    && (!('alg' in jwk) || jwk.alg === 'RS256')
    && typeof jwk.kid === 'string' && typeof jwk.n === 'string' && typeof jwk.e === 'string';
}

function freshFor(headers: Record<string, string>): number {
  const control = headers['cache-control'] ?? '';
  if (/(?:^|,)\s*(?:no-cache|no-store)\b/i.test(control)) return 0;
  const maxAge = /(?:^|,)\s*max-age="?([0-9]+)"?/i.exec(control)?.[1];
  const expires = Date.parse(headers.expires ?? '');
  const age = Number(headers.age);
  const ttl = maxAge === undefined && Number.isFinite(expires)
    ? (expires - Date.now()) / 1_000
    : Number(maxAge ?? 300) - (Number.isFinite(age) && age > 0 ? age : 0);
  return Math.max(0, Math.min(ttl, 86_400)) * 1_000;
}
