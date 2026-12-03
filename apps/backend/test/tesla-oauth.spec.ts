import { createHash, randomBytes } from 'crypto';
import { describe, expect, it } from 'vitest';
import { readJwtSub } from '../src/modules/tesla/crypto/jwt-sub';
import { createPkcePair, pkceS256Challenge } from '../src/modules/tesla/crypto/pkce';
import { decryptToken, encryptToken } from '../src/modules/tesla/crypto/token-cipher';
import { escapeHtml, renderOauthCallbackHtml } from '../src/modules/tesla/oauth/oauth-callback-page';
import { InMemoryKvStore, OAuthStateDirectory } from '../src/modules/tesla/oauth/oauth-state.store';
import { InMemoryTeslaAccountRepository } from '../src/modules/tesla/oauth/tesla-account.repository';
import { TeslaOAuthError, TeslaOAuthService } from '../src/modules/tesla/oauth/tesla-oauth.service';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { TESLA_USER_SCOPE_STRING } from '../src/modules/tesla/tesla.constants';
import type { HttpTransport } from '../src/modules/tesla/http/http-transport';

const ACCESS = 'access-token-plain-value-0123456789';
const REFRESH = 'refresh-token-plain-value-0123456789';

function unsignedJwt(payload: object): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.x`;
}

function testConfig(overrides: NodeJS.ProcessEnv = {}) {
  return loadTeslaConfig({
    NODE_ENV: 'test',
    TESLA_CLIENT_ID: 'test-client-id',
    TESLA_CLIENT_SECRET: 'test-client-secret',
    TESLA_REDIRECT_URI: 'https://api.voltflow.kr/api/v1/auth/tesla/callback',
    TESLA_DOMAIN: 'api.voltflow.kr',
    TESLA_FLEET_API_ENABLED: 'false',
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    ...overrides,
  });
}

function serviceWith(transport: HttpTransport, config = testConfig()) {
  const kv = new InMemoryKvStore();
  const accounts = new InMemoryTeslaAccountRepository();
  const oauth = new TeslaOAuthService(config, new OAuthStateDirectory(kv), accounts, transport);
  return { oauth, kv, accounts, config };
}

describe('Tesla OAuth PKCE and token encryption', () => {
  it('builds an S256 challenge and does not put the verifier on the authorize URL', async () => {
    const calls: string[] = [];
    const { oauth, kv } = serviceWith({
      request: async () => {
        calls.push('called');
        throw new Error('network_disabled_in_test');
      },
    });

    const start = await oauth.beginAuthorization({ userId: 'user-test-1' });
    const url = new URL(start.authorizationUrl);
    const saved = JSON.parse([...kv.values.values()][0].value) as { codeVerifier: string };

    expect(calls).toEqual([]);
    expect(url.origin + url.pathname).toBe('https://auth.tesla.com/oauth2/v3/authorize');
    expect(url.searchParams.get('scope')).toBe(TESLA_USER_SCOPE_STRING);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe(pkceS256Challenge(saved.codeVerifier));
    expect(url.searchParams.get('redirect_uri')).toBe('https://api.voltflow.kr/api/v1/auth/tesla/callback');
    expect(url.searchParams.has('client_secret')).toBe(false);
    expect(url.searchParams.has('code_verifier')).toBe(false);
    expect(start.authorizationUrl.includes(saved.codeVerifier)).toBe(false);
    expect(Object.keys(start)).not.toContain('codeVerifier');
  });

  it('exchanges the code with the stored verifier and stores only ciphertext', async () => {
    const bodies: string[] = [];
    const { oauth, accounts } = serviceWith({
      request: async (input) => {
        bodies.push(input.body ?? '');
        expect(input.url).toBe('https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/token');
        expect(input.url.includes('/api/1/vehicles')).toBe(false);
        return {
          status: 200,
          body: JSON.stringify({
            access_token: ACCESS,
            refresh_token: REFRESH,
            expires_in: 3600,
            id_token: unsignedJwt({ sub: 'tesla-subject-test' }),
          }),
        };
      },
    });

    const start = await oauth.beginAuthorization({ userId: 'user-test-1' });
    const connected = await oauth.completeAuthorization({
      code: 'auth-code-from-test',
      state: start.state,
    });

    expect(connected.connected).toBe(true);
    expect(connected.teslaUserSub).toBe('tesla-subject-test');
    expect(connected.vehiclesSync).toEqual({ attempted: false, reason: 'live_tesla_api_disabled' });
    expect(connected.virtualKey.commandsIssued).toBe(false);
    expect(connected.virtualKey.deepLink).toBe('https://tesla.com/_ak/api.voltflow.kr');
    expect(JSON.stringify(connected).includes(ACCESS)).toBe(false);
    expect(JSON.stringify(connected).includes(REFRESH)).toBe(false);

    const params = new URLSearchParams(bodies[0]);
    expect(params.get('grant_type')).toBe('authorization_code');
    expect(params.get('client_id')).toBe('test-client-id');
    expect(params.get('code_verifier')?.length).toBeGreaterThan(40);
    expect(bodies).toHaveLength(1);

    const stored = [...accounts.accounts.values()][0];
    expect(stored.accessTokenEnc.includes(Buffer.from(ACCESS))).toBe(false);
    expect(decryptToken(stored.accessTokenEnc, oauth['config'].tokenEncryptionKey!)).toBe(ACCESS);
    expect(decryptToken(stored.refreshTokenEnc, oauth['config'].tokenEncryptionKey!)).toBe(REFRESH);
    expect(stored.accessTokenEnc.equals(stored.refreshTokenEnc)).toBe(false);
  });

  it('rejects a replayed state and does not echo Tesla error bodies', async () => {
    let calls = 0;
    const { oauth } = serviceWith({
      request: async () => {
        calls += 1;
        return { status: 400, body: JSON.stringify({ error: 'token-leak-marker' }) };
      },
    });
    const start = await oauth.beginAuthorization({ userId: 'user-test-1' });
    await expect(oauth.completeAuthorization({ code: 'auth-code-from-test', state: start.state })).rejects.toMatchObject({
      code: 'token_exchange_failed',
    });
    await expect(oauth.completeAuthorization({ code: 'auth-code-from-test', state: start.state })).rejects.toMatchObject({
      code: 'oauth_state_invalid',
    });
    expect(calls).toBe(1);
  });

  it('does not refresh against Tesla while live calls are disabled', async () => {
    const { oauth } = serviceWith({
      request: async () => {
        throw new Error('network_disabled_in_test');
      },
    });
    await expect(oauth.refreshStoredAccount('missing')).rejects.toBeInstanceOf(TeslaOAuthError);
    await expect(oauth.refreshStoredAccount('missing')).rejects.toMatchObject({ code: 'live_tesla_api_disabled' });
  });

  it('round-trips AES-256-GCM and rejects tampered ciphertext', () => {
    const key = randomBytes(32);
    const blob = encryptToken('plain-token', key);
    expect(decryptToken(blob, key)).toBe('plain-token');
    const tampered = Buffer.from(blob);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decryptToken(tampered, key)).toThrowError(/token_ciphertext_invalid/);
    expect(() => decryptToken(blob, randomBytes(32))).toThrowError(/token_ciphertext_invalid/);
  });

  it('refuses the zero encryption key in production', () => {
    expect(() =>
      loadTeslaConfig({
        NODE_ENV: 'production',
        TOKEN_ENCRYPTION_KEY: '0'.repeat(64),
      }),
    ).toThrowError(/placeholder/);
  });

  it('reads a subject without calling a network JWKS', () => {
    expect(readJwtSub(unsignedJwt({ sub: 'tesla-subject-test' }))).toBe('tesla-subject-test');
    expect(readJwtSub('not-a-jwt')).toBeNull();
  });

  it('escapes callback errors and does not render tokens', () => {
    const html = renderOauthCallbackHtml({ kind: 'error', error: '<script>alert(1)</script>' });
    expect(html.includes('<script>alert')).toBe(false);
    expect(html).toContain('&lt;script&gt;');
    expect(renderOauthCallbackHtml({ kind: 'connected' }).includes('access_token')).toBe(false);
    expect(escapeHtml(`a&b`)).toBe('a&amp;b');
  });

  it('creates a verifier of the PKCE length', () => {
    const pair = createPkcePair();
    expect(pair.verifier.length).toBeGreaterThanOrEqual(43);
    expect(pair.challenge).toBe(createHash('sha256').update(pair.verifier).digest('base64url'));
  });
});
