import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'crypto';
import { describe, expect, it } from 'vitest';
import { createPkcePair, pkceS256Challenge } from '../src/modules/tesla/crypto/pkce';
import { decryptToken, encryptToken } from '../src/modules/tesla/crypto/token-cipher';
import { escapeHtml, renderOauthCallbackHtml } from '../src/modules/tesla/oauth/oauth-callback-page';
import { InMemoryKvStore, OAuthStateDirectory } from '../src/modules/tesla/oauth/oauth-state.store';
import { InMemoryTeslaAccountRepository } from '../src/modules/tesla/oauth/tesla-account.repository';
import { TeslaIdTokenVerifier } from '../src/modules/tesla/oauth/tesla-id-token.verifier';
import { TeslaOAuthError, TeslaOAuthService } from '../src/modules/tesla/oauth/tesla-oauth.service';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { TESLA_USER_SCOPE_STRING } from '../src/modules/tesla/tesla.constants';
import type { HttpTransport } from '../src/modules/tesla/http/http-transport';

const ACCESS = 'access-token-plain-value-0123456789';
const REFRESH = 'refresh-token-plain-value-0123456789';

const ISSUER = 'https://auth.tesla.com/oauth2/v3/nts';
const JWKS_URL = 'https://auth.tesla.com/oauth2/v3/discovery/thirdparty/keys';
const teslaKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const strangerKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const JWKS = JSON.stringify({
  keys: [{ ...teslaKey.publicKey.export({ format: 'jwk' }), kid: 'tesla-1', alg: 'RS256', use: 'sig' }],
});
const seconds = () => Math.floor(Date.now() / 1000);

function idToken(claims: object = {}, header: object = {}, key: KeyObject = teslaKey.privateKey): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${part({ alg: 'RS256', kid: 'tesla-1', ...header })}.${part({
    iss: ISSUER, aud: 'test-client-id', sub: 'tesla-subject-test', iat: seconds(), exp: seconds() + 300, ...claims,
  })}`;
  return `${input}.${sign('RSA-SHA256', Buffer.from(input), key).toString('base64url')}`;
}

const teslaKeys: HttpTransport = {
  request: async (input) => {
    expect(input.url).toBe(JWKS_URL);
    return { status: 200, body: JWKS };
  },
};

function testConfig(overrides: NodeJS.ProcessEnv = {}) {
  return loadTeslaConfig({
    NODE_ENV: 'test',
    TESLA_CLIENT_ID: 'test-client-id',
    TESLA_CLIENT_SECRET: 'test-client-secret',
    TESLA_REDIRECT_URI: 'https://voltflow.co.kr/auth/callback',
    TESLA_DOMAIN: 'voltflow.co.kr',
    TESLA_FLEET_API_ENABLED: 'false',
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    ...overrides,
  });
}

function serviceWith(transport: HttpTransport, config = testConfig(), keys = teslaKeys) {
  const kv = new InMemoryKvStore();
  const accounts = new InMemoryTeslaAccountRepository();
  const oauth = new TeslaOAuthService(config, new OAuthStateDirectory(kv), accounts, transport, new TeslaIdTokenVerifier(config, keys));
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
    expect(url.searchParams.get('redirect_uri')).toBe('https://voltflow.co.kr/auth/callback');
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
            id_token: idToken(),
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
    expect(connected.virtualKey.deepLink).toBe('https://tesla.com/_ak/voltflow.co.kr');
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

  function connectWith(token: unknown, keys?: HttpTransport) {
    const fixture = serviceWith({
      request: async () => ({
        status: 200,
        body: JSON.stringify({ access_token: ACCESS, refresh_token: REFRESH, expires_in: 3600, id_token: token }),
      }),
    }, undefined, keys);
    const connect = async () => {
      const { state } = await fixture.oauth.beginAuthorization({ userId: 'user-test-1' });
      return fixture.oauth.completeAuthorization({ code: 'auth-code-from-test', state });
    };
    return { ...fixture, connect };
  }

  it.each([
    ['a signature from another key', () => idToken({}, {}, strangerKey.privateKey)],
    ['a token for another app', () => idToken({ aud: 'other-client-id' })],
    ['an expired token', () => idToken({ iat: seconds() - 600, exp: seconds() - 60 })],
    ['another issuer', () => idToken({ iss: 'https://auth.tesla.com/oauth2/v3' })],
    ['an unknown key id', () => idToken({}, { kid: 'unknown' })],
    ['an unsigned token', () => idToken({}, { alg: 'none' })],
    ['text that is not a JWT', () => 'not-a-jwt'],
  ])('refuses the connection for %s and stores nothing', async (_reason, token) => {
    const { connect, accounts } = connectWith(token());
    await expect(connect()).rejects.toMatchObject({ code: 'tesla_id_token_invalid', httpStatus: 401 });
    expect(accounts.accounts.size).toBe(0);
  });

  it('refuses the connection when the id_token is missing or the Tesla keys cannot be loaded', async () => {
    await expect(connectWith(undefined).connect()).rejects.toMatchObject({ code: 'tesla_subject_missing' });
    const { connect, accounts } = connectWith(idToken(), { request: async () => ({ status: 503, body: '' }) });
    await expect(connect()).rejects.toMatchObject({ code: 'tesla_keys_unavailable', httpStatus: 502 });
    expect(accounts.accounts.size).toBe(0);
  });

  it('lets only the listed users connect, and checks again when Tesla answers', async () => {
    let calls = 0;
    const transport: HttpTransport = {
      request: async () => {
        calls++;
        return {
          status: 200,
          body: JSON.stringify({ access_token: ACCESS, refresh_token: REFRESH, expires_in: 3600, id_token: idToken() }),
        };
      },
    };
    const code = 'auth-code-from-test';
    const closed = { code: 'tesla_connect_closed', httpStatus: 403 };
    const { oauth, kv, accounts, config } = serviceWith(transport, testConfig({ TESLA_CONNECT_USER_IDS: 'owner-1, owner-2' }));

    await expect(oauth.beginAuthorization({ userId: 'user-test-1' })).rejects.toMatchObject(closed);
    expect(kv.values.size).toBe(0);

    const { state } = await oauth.beginAuthorization({ userId: 'owner-2' });
    config.connectUserIds = new Set(['owner-1']);
    await expect(oauth.completeAuthorization({ code, state })).rejects.toMatchObject(closed);
    expect(calls).toBe(0);
    expect(accounts.accounts.size).toBe(0);

    const owner = await oauth.beginAuthorization({ userId: 'owner-1' });
    await expect(oauth.completeAuthorization({ code, state: owner.state })).resolves.toMatchObject({ connected: true });
  });

  it('opens connecting to everyone only when the list is empty', () => {
    expect(testConfig().connectUserIds).toBeNull();
    expect(testConfig({ TESLA_CONNECT_USER_IDS: ' ' }).connectUserIds).toBeNull();
    expect(() => testConfig({ TESLA_CONNECT_USER_IDS: ',' })).toThrow('TESLA_CONNECT_USER_IDS');
    expect(() => testConfig({ TESLA_CONNECT_USER_IDS: 'me@example.com' })).toThrow('TESLA_CONNECT_USER_IDS');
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
