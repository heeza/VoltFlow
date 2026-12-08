import 'reflect-metadata';
import { generateKeyPairSync, randomBytes } from 'crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { signAccessToken } from '../src/modules/auth/access-token';
import { configureApp, handleTeslaPublicKey, type PublicKeyResponse } from '../src/bootstrap';
import { loadDotEnvFile } from '../src/config/load-dot-env';
import { assertTeslaPublicKeyPem, TeslaPublicKeyService } from '../src/modules/tesla/public-key/tesla-public-key.service';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { TESLA_CONFIG } from '../src/modules/tesla/tesla.tokens';

function p256() {
  return generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
}

function mockRes(): PublicKeyResponse & { statusCode: number; body: unknown } {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    type() {
      return this;
    },
    set() {
      return this;
    },
    send(body: unknown) {
      this.body = body;
    },
  };
  return res;
}

describe('Tesla public key', () => {
  it('serves a canonical P-256 public key and refuses a private key', () => {
    const { publicKey, privateKey } = p256();
    const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const canonical = assertTeslaPublicKeyPem(publicPem.replace(/\n/g, '\\n'));
    expect(canonical).toContain('BEGIN PUBLIC KEY');
    expect(canonical).not.toContain('PRIVATE KEY');

    const service = new TeslaPublicKeyService(loadTeslaConfig({ TESLA_PUBLIC_KEY_PEM: privatePem, NODE_ENV: 'test' }));
    const res = mockRes();
    handleTeslaPublicKey(service, res);
    expect(res.statusCode).toBe(503);
    const body = JSON.stringify(res.body);
    expect(body).toContain('private_key_refused');
    const secretLine = privatePem.split('\n').find((line) => line && !line.includes('PRIVATE KEY'));
    expect(secretLine ? body.includes(secretLine) : false).toBe(false);

    const missing = mockRes();
    handleTeslaPublicKey(new TeslaPublicKeyService(loadTeslaConfig({ NODE_ENV: 'test' })), missing);
    expect(missing.statusCode).toBe(503);
    expect(JSON.stringify(missing.body)).toContain('tesla_public_key_not_configured');
  });

  it('reads the public key from a file path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'voltflow-pub-'));
    try {
      const publicPem = p256().publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const path = join(dir, 'public-key.pem');
      writeFileSync(path, publicPem);
      const loaded = new TeslaPublicKeyService(loadTeslaConfig({ TESLA_PUBLIC_KEY_PATH: path, NODE_ENV: 'test' })).load();
      expect(loaded.ok).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Tesla HTTP routes and Phase 1 demo routes', () => {
  let app: INestApplication;
  let base: string;
  let bearer: Record<string, string>;
  const outbound: string[] = [];
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    const { publicKey } = p256();
    process.env.NODE_ENV = 'test';
    process.env.TESLA_FLEET_API_ENABLED = 'false';
    process.env.TELEMETRY_WORKER_ENABLED = 'false';
    process.env.TESLA_PERSISTENCE = 'memory';
    process.env.TESLA_OAUTH_STATE_STORE = 'memory';
    process.env.TESLA_CLIENT_ID = 'test-client-id';
    process.env.TESLA_CLIENT_SECRET = 'test-client-secret';
    process.env.TESLA_REDIRECT_URI = 'https://api.voltflow.kr/api/v1/auth/tesla/callback';
    process.env.TESLA_DOMAIN = 'api.voltflow.kr';
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    const authSecret = randomBytes(32).toString('hex');
    process.env.VOLTFLOW_AUTH_SECRET = authSecret;
    delete process.env.VOLTFLOW_AUTH_ISSUER;
    bearer = { Authorization: `Bearer ${signAccessToken({ userId: 'user-test-1' }, authSecret)}` };
    process.env.TESLA_PUBLIC_KEY_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    delete process.env.TESLA_PUBLIC_KEY_PATH;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      outbound.push(String(input));
      throw new Error('network_disabled_in_test');
    }) as typeof fetch;

    app = await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false });
    configureApp(app);
    await app.listen(0);
    const address = app.getHttpServer().address();
    const port = typeof address === 'object' && address ? address.port : 0;
    base = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    globalThis.fetch = originalFetch;
    await app?.close();
  });

  it('serves the well-known key outside /api/v1 and answers vehicle state without a stub', async () => {
    const key = await originalFetch(`${base}/.well-known/appspecific/com.tesla.3p.public-key.pem`);
    const pem = await key.text();
    expect(key.status).toBe(200);
    expect(key.headers.get('content-type')).toContain('application/x-pem-file');
    expect(pem).toContain('BEGIN PUBLIC KEY');
    expect(pem).not.toContain('PRIVATE KEY');

    const prefixed = await originalFetch(`${base}/api/v1/.well-known/appspecific/com.tesla.3p.public-key.pem`);
    expect(prefixed.status).toBe(404);

    const health = await originalFetch(`${base}/api/v1/health`);
    expect((await health.json()).status).toBe('ok');

    const state = await originalFetch(`${base}/api/v1/vehicles/demo-1/state`, { headers: bearer });
    // The stubbed demo state is gone: with no stored vehicle the Sleep Guard read is a 404.
    expect(state.status).toBe(404);
    expect(await state.json()).toEqual({ error: 'vehicle_not_found' });
  });

  it('starts OAuth and virtual-key onboarding without outbound Tesla calls', async () => {
    const authorize = await originalFetch(`${base}/api/v1/auth/tesla/authorize`, { headers: bearer });
    const authBody = await authorize.json();
    expect(authorize.status).toBe(200);
    expect(authBody.authorizationUrl).toContain('https://auth.tesla.com/oauth2/v3/authorize');
    expect(authBody.authorizationUrl).not.toContain('client_secret');
    expect(authBody.scopes).toContain('vehicle_charging_cmds');

    const callback = await originalFetch(`${base}/api/v1/auth/tesla/callback?error=${encodeURIComponent('<script>')}`);
    const html = await callback.text();
    expect(callback.status).toBe(400);
    expect(html.includes('<script>')).toBe(false);
    expect(html).toContain('&lt;script&gt;');

    const link = await originalFetch(`${base}/api/v1/vehicles/demo-1/virtual-key`, { headers: bearer });
    const linkBody = await link.json();
    expect(linkBody.deepLink).toBe('https://tesla.com/_ak/api.voltflow.kr');
    expect(linkBody.commandsIssued).toBe(false);

    const enable = await originalFetch(`${base}/api/v1/vehicles/demo-1/telemetry/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...bearer },
      body: JSON.stringify({ ownerApprovedInTeslaApp: true }),
    });
    const enableBody = await enable.json();
    expect(enable.status).toBe(200);
    expect(enableBody.telemetryDispatched).toBe(false);
    expect(enableBody.commandsIssued).toBe(false);
    expect(enableBody.reason).toBe('live_tesla_api_disabled');
    expect(enableBody.preparedRequest.path).toBe('/api/1/vehicles/fleet_telemetry_config');

    expect(outbound).toEqual([]);
    expect(app.get(TESLA_CONFIG).fleetApiEnabled).toBe(false);
  });
});

describe('API authentication over HTTP', () => {
  let app: INestApplication;
  let base: string;
  const secret = randomBytes(32).toString('hex');

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.TESLA_FLEET_API_ENABLED = 'false';
    process.env.TELEMETRY_WORKER_ENABLED = 'false';
    process.env.TESLA_PERSISTENCE = 'memory';
    process.env.TESLA_OAUTH_STATE_STORE = 'memory';
    process.env.TESLA_CLIENT_ID = 'test-client-id';
    process.env.TESLA_CLIENT_SECRET = 'test-client-secret';
    process.env.TESLA_REDIRECT_URI = 'https://api.voltflow.kr/api/v1/auth/tesla/callback';
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    process.env.VOLTFLOW_AUTH_SECRET = secret;
    delete process.env.VOLTFLOW_AUTH_ISSUER;
    process.env.TESLA_PUBLIC_KEY_PEM = p256().publicKey.export({ type: 'spki', format: 'pem' }).toString();
    delete process.env.TESLA_PUBLIC_KEY_PATH;
    app = await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false });
    configureApp(app);
    await app.listen(0);
    const address = app.getHttpServer().address();
    base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  const post = (path: string, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ ownerApprovedInTeslaApp: true, sharedText: 'x', chargeType: 'AC_SLOW', slices: [], tariffs: [] }),
    });

  it('rejects anonymous calls to vehicle, OAuth start, charging and nav routes', async () => {
    const gets = [
      '/api/v1/vehicles/demo-1/state',
      '/api/v1/vehicles/demo-1/virtual-key',
      '/api/v1/auth/tesla/authorize',
      '/api/v1/charging/kr-providers',
      '/api/v1/kr-charging/providers',
      '/api/v1/locations',
      '/api/v1/vehicles/demo-1/charges',
      '/api/v1/vehicles/demo-1/charges/monthly-summary?month=2026-03',
    ];
    for (const path of gets) {
      const res = await fetch(`${base}${path}`);
      expect(res.status, path).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
    const posts = [
      '/api/v1/vehicles/demo-1/telemetry/enable',
      '/api/v1/vehicles/demo-1/commands/frunk',
      '/api/v1/vehicles/demo-1/nav/share',
      '/api/v1/charging/simulate-cost',
    ];
    for (const path of posts) expect((await post(path)).status, path).toBe(401);
    const override = await fetch(`${base}/api/v1/charges/11111111-1111-4111-8111-111111111111/tariff`, { method: 'PATCH' });
    expect(override.status).toBe(401);
  });

  it('rejects malformed, wrongly signed and expired tokens', async () => {
    const other = signAccessToken({ userId: 'user-test-1' }, randomBytes(32).toString('hex'));
    const expired = signAccessToken({ userId: 'user-test-1', ttlSeconds: 60 }, secret, Date.now() - 3_600_000);
    for (const header of ['Bearer not-a-jwt', `Bearer ${other}`, `Bearer ${expired}`, `Basic ${expired}`]) {
      const res = await fetch(`${base}/api/v1/vehicles/demo-1/state`, { headers: { Authorization: header } });
      expect(res.status, header.slice(0, 12)).toBe(401);
    }
  });

  it('serves saved locations and the legacy Korean charging presets to authenticated callers', async () => {
    const token = signAccessToken({ userId: 'user-test-1' }, secret);
    const headers = { Authorization: `Bearer ${token}` };
    const locations = await fetch(`${base}/api/v1/locations`, { headers });
    expect(locations.status).toBe(200);
    expect(await locations.json()).toEqual([]);

    const presets = await fetch(`${base}/api/v1/charging/kr-providers`, { headers });
    expect(presets.status).toBe(200);
    expect(await presets.json()).toContainEqual({ code: 'KEPCO', nameKo: '한국전력(KEPCO)', defaultAcOffPeakKrw: 215 });
  });

  it('accepts a valid token and keeps health, OAuth callback and the public key open', async () => {
    const token = signAccessToken({ userId: 'user-test-1' }, secret);
    const ok = await fetch(`${base}/api/v1/vehicles`, { headers: { Authorization: `Bearer ${token}` } });
    expect(ok.status).toBe(200);
    // Without a database there is no stored vehicle, so the state read is a 404, not a stub.
    const state = await fetch(`${base}/api/v1/vehicles/demo-1/state`, { headers: { Authorization: `Bearer ${token}` } });
    expect(state.status).toBe(404);

    expect((await fetch(`${base}/api/v1/health`)).status).toBe(200);
    expect((await fetch(`${base}/.well-known/appspecific/com.tesla.3p.public-key.pem`)).status).toBe(200);
    // The callback is public: without a one-time state it is refused by the OAuth layer (not by the guard).
    const callback = await fetch(`${base}/api/v1/auth/tesla/callback?code=x&state=unknown`);
    expect(callback.status).not.toBe(401);
    expect((await fetch(`${base}/api/v1/auth/tesla/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'x', state: 'unknown' }),
    })).status).not.toBe(401);
  });
});

describe('dotenv loader', () => {
  it('does not override existing variables', () => {
    const dir = mkdtempSync(join(tmpdir(), 'voltflow-env-'));
    const path = join(dir, '.env');
    try {
      writeFileSync(path, '# comment\nVOLTFLOW_DOTENV_TEST=from-file\nVOLTFLOW_DOTENV_PRESERVE=from-file\n');
      process.env.VOLTFLOW_DOTENV_PRESERVE = 'kept';
      delete process.env.VOLTFLOW_DOTENV_TEST;
      loadDotEnvFile(path);
      expect(process.env.VOLTFLOW_DOTENV_TEST).toBe('from-file');
      expect(process.env.VOLTFLOW_DOTENV_PRESERVE).toBe('kept');
    } finally {
      delete process.env.VOLTFLOW_DOTENV_TEST;
      delete process.env.VOLTFLOW_DOTENV_PRESERVE;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('documented env and local Tesla config', () => {
  it('lists every new variable in .env.example and keeps secrets out of the telemetry example', () => {
    const example = readFileSync(join(__dirname, '../.env.example'), 'utf8');
    const configModule = readFileSync(join(__dirname, '../src/modules/tesla/tesla.constants.ts'), 'utf8');
    const keys = [...configModule.matchAll(/'([A-Z0-9_]+)'/g)].map((match) => match[1]);
    const documented = keys.filter((key) => key === key.toUpperCase() && key.includes('_') || key === 'PORT');
    for (const key of documented) {
      if (['OPENID', 'OFFLINE_ACCESS'].includes(key)) continue;
      expect(example.includes(`${key}=`), key).toBe(true);
    }
    expect(example).toContain('your_tesla_client_secret');
    expect(example).not.toContain('BEGIN PRIVATE KEY');
    expect(example).not.toContain('BEGIN EC PRIVATE KEY');

    const telemetry = JSON.parse(readFileSync(join(__dirname, '../../../infra/fleet-telemetry/config.example.json'), 'utf8'));
    expect(telemetry.transmit_decoded_records).toBe(true);
    expect(telemetry.redis.publish_vin_topics).toBe(true);
    expect(telemetry.redis.password).toBeUndefined();
    expect(telemetry.namespace).toBe('voltflow');

    const compose = readFileSync(join(__dirname, '../../../infra/docker-compose.yml'), 'utf8');
    expect(compose).toContain('tesla/fleet-telemetry:latest');
    expect(compose).toContain('tesla/vehicle-command:latest');
    expect(compose).toContain('config.example.json:/etc/fleet-telemetry/config.json:ro');
  });
});
