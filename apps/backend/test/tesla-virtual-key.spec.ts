import { randomBytes, X509Certificate } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { encryptToken } from '../src/modules/tesla/crypto/token-cipher';
import { FleetTelemetryClient } from '../src/modules/tesla/fleet/fleet-api.client';
import { buildFleetTelemetryConfig, VOLTFLOW_TELEMETRY_FIELDS } from '../src/modules/tesla/fleet/fleet-telemetry-config';
import type { HttpRequest, HttpTransport } from '../src/modules/tesla/http/http-transport';
import { loadTeslaConfig, type TeslaConfig } from '../src/modules/tesla/tesla.config';
import { MemoryVehicleFlagStore } from '../src/modules/tesla/virtual-key/vehicle-flag.store';
import {
  PostgresVehicleCredentialLookup,
  VEHICLE_DISPATCH_SQL,
  type VehicleCredentialLookup,
} from '../src/modules/tesla/virtual-key/vehicle-credential.lookup';
import { VirtualKeyService } from '../src/modules/tesla/virtual-key/virtual-key.service';
import { unmetered } from './tesla-usage.fixture';

const VEHICLE_ID = '11111111-1111-4111-8111-111111111111';
const VEHICLE_REF = 'vehicle-ref-alpha';
const ACCESS = 'test-access-token';

function config(overrides: NodeJS.ProcessEnv = {}): TeslaConfig {
  return loadTeslaConfig({
    NODE_ENV: 'test',
    TESLA_DOMAIN: 'voltflow.co.kr',
    TESLA_FLEET_API_ENABLED: 'false',
    TESLA_COMMAND_PROXY_URL: 'https://localhost:4444',
    TESLA_TELEMETRY_HOST: 'telemetry.voltflow.co.kr',
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    ...overrides,
  });
}

function recordingTransport(): HttpTransport & { calls: HttpRequest[] } {
  const calls: HttpRequest[] = [];
  return {
    calls,
    request: async (input) => {
      calls.push(input);
      return { status: 200, body: '{"response":{"updated_vehicles":1}}' };
    },
  };
}

describe('Virtual Key pairing and fleet telemetry config', () => {
  it('returns the Tesla app deep link and does not issue a command', () => {
    const transport = recordingTransport();
    const service = new VirtualKeyService(
      config(),
      new FleetTelemetryClient(config(), transport),
      new MemoryVehicleFlagStore(),
      { findForDispatch: async () => { throw new Error('should_not_lookup'); } },
      unmetered,
    );

    const link = service.pairingLink('demo-1');
    expect(link.deepLink).toBe('https://tesla.com/_ak/voltflow.co.kr');
    expect(link.deepLink.includes('?')).toBe(false);
    expect(link.publicKeyUrl).toBe('https://voltflow.co.kr/.well-known/appspecific/com.tesla.3p.public-key.pem');
    expect(link.commandsIssued).toBe(false);
    expect(link.instructions.toLowerCase()).toContain('near the car');
    expect(transport.calls).toHaveLength(0);
  });

  it('does not call Tesla until the owner approves and the live flag is on', async () => {
    const transport = recordingTransport();
    const flags = new MemoryVehicleFlagStore();
    const service = new VirtualKeyService(
      config(),
      new FleetTelemetryClient(config(), transport),
      flags,
      { findForDispatch: async () => { throw new Error('should_not_lookup'); } },
      unmetered,
    );

    const waiting = await service.enableTelemetry('demo-1', false);
    expect(waiting.reason).toBe('owner_approval_required');
    expect(waiting.telemetryDispatched).toBe(false);
    expect(waiting.commandsIssued).toBe(false);
    expect(flags.isPaired('demo-1')).toBe(false);

    const approved = await service.enableTelemetry('demo-1', true);
    expect(approved.reason).toBe('live_tesla_api_disabled');
    expect(approved.virtualKeyPairedLocally).toBe(true);
    expect(approved.telemetryDispatched).toBe(false);
    expect(approved.teslaAccepted).toBe(false);
    expect(approved.preparedRequest.path).toBe('/api/1/vehicles/fleet_telemetry_config');
    // The owner's answer is not known here, so the car is not asked for its location.
    expect(approved.preparedRequest.config.fields).not.toContain('Location');
    expect(approved.preparedRequest.config.fields).toContain('BatteryLevel');
    expect(approved.preparedRequest.config.fields).not.toContain('PedalPosition');
    expect(JSON.stringify(approved).includes(VEHICLE_REF)).toBe(false);
    expect(transport.calls).toHaveLength(0);
  });

  it('posts fleet_telemetry_config through the command proxy only for a stored ref', async () => {
    const live = config({ TESLA_FLEET_API_ENABLED: 'true', TESLA_TELEMETRY_CA_PEM: 'TEST-CA-PLACEHOLDER' });
    const transport = recordingTransport();
    const client = new FleetTelemetryClient(live, transport);
    const disabled = await client.configure({ accessToken: ACCESS, vehicleRefs: [VEHICLE_REF], config: buildFleetTelemetryConfig(live, true) });
    expect(disabled.dispatched).toBe(true);

    const off = new FleetTelemetryClient(config(), transport);
    transport.calls.length = 0;
    const skipped = await off.configure({ accessToken: ACCESS, vehicleRefs: [VEHICLE_REF], config: buildFleetTelemetryConfig(live, true) });
    expect(skipped).toMatchObject({ dispatched: false, reason: 'live_tesla_api_disabled' });
    expect(transport.calls).toHaveLength(0);

    const sent = await client.configure({ accessToken: ACCESS, vehicleRefs: [VEHICLE_REF], config: buildFleetTelemetryConfig(live, true) });
    expect(sent.teslaAccepted).toBe(true);
    expect(transport.calls).toHaveLength(1);
    expect(transport.calls[0].url).toBe('https://localhost:4444/api/1/vehicles/fleet_telemetry_config');
    expect(transport.calls[0].url.includes('fleet-api.prd')).toBe(false);
    const body = JSON.parse(transport.calls[0].body ?? '{}') as {
      vins: string[];
      config: { hostname: string; ca: string; fields: Record<string, unknown> };
    };
    expect(body.vins).toEqual([VEHICLE_REF]);
    expect(body.config.hostname).toBe('telemetry.voltflow.co.kr');
    expect(body.config.ca).toBe('TEST-CA-PLACEHOLDER\n');
    expect(body.config.fields.PedalPosition).toBeUndefined();
    expect(Object.keys(VOLTFLOW_TELEMETRY_FIELDS)).toContain('Gear');
  });

  it('dispatches from stored ciphertext without returning the token or vehicle ref', async () => {
    const live = config({ TESLA_FLEET_API_ENABLED: 'true' });
    const ciphertext = encryptToken(ACCESS, live.tokenEncryptionKey!);
    const lookup = new PostgresVehicleCredentialLookup(
      {
        query: async (sql: string, params?: unknown[]) => {
          expect(sql).toBe(VEHICLE_DISPATCH_SQL);
          expect(params).toEqual([VEHICLE_ID]);
          return {
            rows: [
              {
                vehicle_ref: VEHICLE_REF,
                access_token_enc: ciphertext,
                token_expires_at: new Date(Date.now() + 60_000).toISOString(),
              },
            ],
          };
        },
      },
      live,
    );
    const transport = recordingTransport();
    const service = new VirtualKeyService(live, new FleetTelemetryClient(live, transport), new MemoryVehicleFlagStore(), lookup, unmetered);

    const result = await service.enableTelemetry(VEHICLE_ID, true);
    expect(result.telemetryDispatched).toBe(true);
    expect(result.teslaAccepted).toBe(true);
    expect(JSON.stringify(result).includes(ACCESS)).toBe(false);
    expect(JSON.stringify(result).includes(VEHICLE_REF)).toBe(false);
    expect(transport.calls[0].headers.Authorization).toBe(`Bearer ${ACCESS}`);
    expect(transport.calls[0].body?.includes(VEHICLE_REF)).toBe(true);
  });

  it('does not dispatch an expired token', async () => {
    const live = config({ TESLA_FLEET_API_ENABLED: 'true' });
    const lookup: VehicleCredentialLookup = { findForDispatch: async () => 'expired' };
    const transport = recordingTransport();
    const service = new VirtualKeyService(live, new FleetTelemetryClient(live, transport), new MemoryVehicleFlagStore(), lookup, unmetered);
    const result = await service.enableTelemetry(VEHICLE_ID, true);
    expect(result.reason).toBe('access_token_expired');
    expect(result.telemetryDispatched).toBe(false);
    expect(transport.calls).toHaveLength(0);
  });

  it('asks the car for its location only while the owner agrees, and remembers what Tesla accepted', async () => {
    const live = config({ TESLA_FLEET_API_ENABLED: 'true' });
    let locationAllowed = true;
    const lookup: VehicleCredentialLookup = {
      findForDispatch: async () => ({ vehicleRef: VEHICLE_REF, accessToken: ACCESS, expiresAt: new Date(), locationAllowed }),
    };
    const transport = recordingTransport();
    const flags = new MemoryVehicleFlagStore();
    const service = new VirtualKeyService(live, new FleetTelemetryClient(live, transport), flags, lookup, unmetered);
    const sent = () => Object.keys(JSON.parse(transport.calls.at(-1)!.body!).config.fields);

    const enabled = await service.enableTelemetry(VEHICLE_ID, true);
    expect(enabled.preparedRequest.config.fields).toContain('Location');
    expect(sent()).toContain('Location');
    expect(flags.location.get(VEHICLE_ID)).toBe(true);

    locationAllowed = false;
    await service.syncTelemetryConfig(VEHICLE_ID);
    expect(sent()).not.toContain('Location');
    expect(sent()).toContain('BatteryLevel');
    expect(flags.location.get(VEHICLE_ID)).toBe(false);
  });

  it('sends the Let\'s Encrypt roots unless another certificate is configured', () => {
    const { ca } = buildFleetTelemetryConfig(config(), false);
    const roots = ca.match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----/g) ?? [];
    expect(roots.map((pem) => new X509Certificate(pem).subject).join()).toMatch(/ISRG Root X1.*ISRG Root X2/s);
  });

  it('leaves the car unapproved and names the reason when Tesla does not take the config', async () => {
    const live = config({ TESLA_FLEET_API_ENABLED: 'true' });
    const lookup: VehicleCredentialLookup = {
      findForDispatch: async () => ({ vehicleRef: VEHICLE_REF, accessToken: ACCESS, expiresAt: new Date(), locationAllowed: true }),
    };
    const flags = new MemoryVehicleFlagStore();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer = async (status: number, body: string) =>
      new VirtualKeyService(live, new FleetTelemetryClient(live, { request: async () => ({ status, body }) }), flags, lookup, unmetered)
        .enableTelemetry(VEHICLE_ID, true);

    const skipped = JSON.stringify({ response: { updated_vehicles: 0, skipped_vehicles: { missing_key: [VEHICLE_REF], max_configs: [] } } });
    expect(await answer(200, skipped)).toMatchObject({ teslaAccepted: false, virtualKeyPairedLocally: false, reason: 'missing_key' });
    expect(await answer(400, `{"error":"ca is not a valid PEM","vin":"${VEHICLE_REF}"}`)).toMatchObject({
      teslaAccepted: false, reason: 'fleet_telemetry_config_rejected',
    });
    expect(flags.isPaired(VEHICLE_ID)).toBe(false);
    expect(JSON.stringify(log.mock.calls)).toContain('ca is not a valid PEM');
    expect(JSON.stringify(log.mock.calls)).not.toContain(VEHICLE_REF);
    log.mockRestore();

    const accepted = JSON.stringify({ response: { updated_vehicles: 1, skipped_vehicles: { missing_key: [] } } });
    expect(await answer(200, accepted)).toMatchObject({ teslaAccepted: true, virtualKeyPairedLocally: true });
    expect(flags.isPaired(VEHICLE_ID)).toBe(true);
  });

  it('retries pending disconnects after token refresh, backs off on 503, and drops revoked or expired rows', async () => {
    const live = config({ TESLA_FLEET_API_ENABLED: 'true', TESLA_CLIENT_ID: 'client-1', TESLA_CLIENT_SECRET: 'secret-1' });
    const key = live.tokenEncryptionKey!;
    const now = Date.parse('2026-12-29T06:00:00Z');
    const calls: HttpRequest[] = [];
    let fleetStatus = 503;
    let refreshStatus = 200;
    const transport: HttpTransport = {
      request: async (input) => {
        calls.push(input);
        if (input.url === live.tokenUrl) {
          return {
            status: refreshStatus,
            body: JSON.stringify({ access_token: 'fresh-access', refresh_token: 'fresh-refresh', expires_in: 3600 }),
          };
        }
        return { status: fleetStatus, body: '' };
      },
    };
    const { MemoryTelemetryDisconnectStore } = await import('../src/modules/tesla/virtual-key/telemetry-disconnect.store');
    const { TeslaOAuthService } = await import('../src/modules/tesla/oauth/tesla-oauth.service');
    const { InMemoryKvStore, OAuthStateDirectory } = await import('../src/modules/tesla/oauth/oauth-state.store');
    const { InMemoryTeslaAccountRepository } = await import('../src/modules/tesla/oauth/tesla-account.repository');
    const { TeslaIdTokenVerifier } = await import('../src/modules/tesla/oauth/tesla-id-token.verifier');

    const disconnects = new MemoryTelemetryDisconnectStore();
    const oauth = new TeslaOAuthService(
      live,
      new OAuthStateDirectory(new InMemoryKvStore()),
      new InMemoryTeslaAccountRepository(),
      transport,
      new TeslaIdTokenVerifier(live, transport),
    );
    oauth.clock = () => now;
    const service = new VirtualKeyService(
      live,
      new FleetTelemetryClient(live, transport),
      new MemoryVehicleFlagStore(),
      { findForDispatch: async () => null },
      unmetered,
      disconnects,
      oauth,
    );
    service.clock = () => now;

    // 1. Expired access token + transient 503 -> refreshes token, reschedules with 1h backoff & rotated token
    disconnects.seed({
      id: 'd-1',
      vin: VEHICLE_REF,
      accessTokenEnc: encryptToken('old-access', key),
      refreshTokenEnc: encryptToken('old-refresh', key),
      tokenExpiresAt: new Date(now - 60_000),
      attempts: 0,
      nextAttemptAt: new Date(now - 1_000),
      expiresAt: new Date(now + 7 * 86_400_000),
    });
    // 2. Expired row (> 7d) -> dropped without hitting Tesla
    disconnects.seed({
      id: 'd-expired',
      vin: 'EXPIREDVIN0000001',
      accessTokenEnc: encryptToken('x', key),
      refreshTokenEnc: encryptToken('y', key),
      tokenExpiresAt: new Date(now + 60_000),
      attempts: 0,
      nextAttemptAt: new Date(now - 1_000),
      expiresAt: new Date(now - 1_000),
    });

    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const first = await service.retryPendingDisconnects();
      expect(first).toEqual({ removed: 0, rescheduled: 1, dropped: 1 });
      expect(disconnects.items.has('d-expired')).toBe(false);
      expect(disconnects.items.get('d-1')?.attempts).toBe(1);
      expect(disconnects.items.get('d-1')?.nextAttemptAt.getTime()).toBe(now + 3_600_000);
      expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
      expect(calls.find((c) => c.method === 'DELETE')?.headers.Authorization).toBe('Bearer fresh-access');

      // 3. Next sweep after 1h -> Tesla answers 200 -> removed cleanly without refreshing again
      fleetStatus = 200;
      service.clock = () => now + 3_600_000;
      const second = await service.retryPendingDisconnects();
      expect(second).toEqual({ removed: 1, rescheduled: 0, dropped: 0 });
      expect(disconnects.items.size).toBe(0);

      // 4. Revoked refresh token -> dropped immediately
      refreshStatus = 400;
      disconnects.seed({
        id: 'd-revoked',
        vin: 'REVOKEDVIN0000001',
        accessTokenEnc: encryptToken('old-access', key),
        refreshTokenEnc: encryptToken('revoked-refresh', key),
        tokenExpiresAt: new Date(now),
        attempts: 0,
        nextAttemptAt: new Date(now),
        expiresAt: new Date(now + 86_400_000),
      });
      const third = await service.retryPendingDisconnects();
      expect(third).toEqual({ removed: 0, rescheduled: 0, dropped: 1 });
      expect(disconnects.items.size).toBe(0);
    } finally {
      log.mockRestore();
    }
  });
});
