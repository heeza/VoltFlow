import { randomBytes, randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PostgresSubscriptionsStore } from '../../src/modules/subscriptions/subscriptions.store';
import { encryptToken } from '../../src/modules/tesla/crypto/token-cipher';
import { FleetTelemetryClient } from '../../src/modules/tesla/fleet/fleet-api.client';
import type { HttpRequest } from '../../src/modules/tesla/http/http-transport';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
import { InMemoryVehicleStateCache, TelemetryIngestionService } from '../../src/modules/tesla/telemetry/telemetry-ingestion.service';
import { PostgresTelemetryRepository } from '../../src/modules/tesla/telemetry/telemetry.repository';
import type { TeslaUsageService } from '../../src/modules/tesla/usage/tesla-usage.service';
import { PostgresTelemetryDisconnectStore } from '../../src/modules/tesla/virtual-key/telemetry-disconnect.store';
import { NestVehicleFlagStore } from '../../src/modules/tesla/virtual-key/vehicle-flag.store';
import { VirtualKeyService } from '../../src/modules/tesla/virtual-key/virtual-key.service';
import { AccountController } from '../../src/modules/users/account.controller';
import { PostgresAccountExportStore } from '../../src/modules/users/account-export.store';
import { PostgresUsersStore } from '../../src/modules/users/users.store';
import { entitlementsFor } from '../entitlement.fixture';
import { meteredBy } from '../tesla-usage.fixture';
import { grantPro, probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

describe.skipIf(!reachable)('Tesla usage, trial and limits against Postgres', () => {
  let pool: Pool;
  let usage: TeslaUsageService;
  let subscriptions: PostgresSubscriptionsStore;
  let keys: VirtualKeyService;
  let calls: HttpRequest[];
  let teslaStatus: number;
  let userId: string;
  let vin: string;
  let vehicleId: string;
  const encKey = randomBytes(32);
  const users: string[] = [];
  const vins: string[] = [];

  beforeAll(() => { pool = new Pool({ connectionString: DATABASE_URL, max: 6, application_name: 'voltflow-itest' }); });
  afterAll(async () => {
    await pool?.query('DELETE FROM users WHERE id = ANY($1)', [users]);
    await pool?.query('DELETE FROM pending_telemetry_disconnects WHERE vin = ANY($1)', [vins]);
    await pool?.query(`DELETE FROM trial_vehicles WHERE vin_hash IN (SELECT encode(sha256(convert_to(v, 'UTF8')), 'hex') FROM unnest($1::text[]) v)`, [vins]);
    await pool?.end();
  });

  async function insertUser(): Promise<string> {
    const id = randomUUID();
    users.push(id);
    await pool.query(`INSERT INTO users (id, email, auth_provider) VALUES ($1, $2, 'itest')`, [id, `${testId('itest-')}@example.invalid`]);
    return id;
  }
  async function insertCar(owner: string, carVin = testId('ITEST')): Promise<string> {
    vins.push(carVin);
    const accessEnc = encryptToken('tok', encKey);
    const refreshEnc = encryptToken('ref', encKey);
    return (await pool.query(
      `WITH a AS (INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
         VALUES ($1, $2, $4, $5, now() + interval '1 hour') RETURNING id)
       INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id) SELECT id, $3, 1 FROM a RETURNING id`,
      [owner, testId('sub-'), carVin, accessEnc, refreshEnc],
    )).rows[0].id;
  }

  beforeEach(async () => {
    calls = [];
    teslaStatus = 200;
    usage = meteredBy(pool);
    subscriptions = new PostgresSubscriptionsStore(pool);
    const config = loadTeslaConfig({
      NODE_ENV: 'test',
      TESLA_PERSISTENCE: 'postgres',
      DATABASE_URL,
      TESLA_FLEET_API_ENABLED: 'true',
      TOKEN_ENCRYPTION_KEY: encKey.toString('hex'),
    });
    keys = new VirtualKeyService(
      config,
      new FleetTelemetryClient(config, { request: async (input) => (calls.push(input), { status: teslaStatus, body: '' }) }),
      new NestVehicleFlagStore(config, pool),
      { findForDispatch: async (id) => ({ vehicleRef: id, accessToken: 'tok', expiresAt: new Date(), locationAllowed: false, destinationWanted: false }) },
      usage,
      new PostgresTelemetryDisconnectStore(pool),
    );
    userId = await insertUser();
    vin = testId('ITEST');
    vehicleId = await insertCar(userId, vin);
  });

  const endTrial = () => pool.query(`UPDATE subscriptions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [userId]);
  const setUsed = (column: 'commands' | 'wakes' | 'signals', value: number) =>
    pool.query(`UPDATE tesla_usage SET ${column} = $2 WHERE user_id = $1`, [userId, value]);
  const wantedFields = () => Object.keys(JSON.parse(calls.at(-1)!.body!).config.fields);

  it('starts 14 days of Pro when Tesla accepts the first config, not before', async () => {
    expect(await usage.usageOf(userId)).toMatchObject({ trialAvailable: true });
    expect(await usage.reserve(vehicleId, 'commands')).toBe('connection_unfinished');

    teslaStatus = 403;
    expect(await keys.enableTelemetry(vehicleId, true)).toMatchObject({ teslaAccepted: false });
    expect(await subscriptions.effective(userId)).toMatchObject({ plan: 'FREE', trial: false });

    teslaStatus = 200;
    expect(await keys.enableTelemetry(vehicleId, true)).toMatchObject({ teslaAccepted: true });
    const trial = (await subscriptions.effective(userId))!;
    expect(trial).toMatchObject({ plan: 'PRO', trial: true });
    expect((+trial.expires_at! - Date.now()) / 86_400_000).toBeCloseTo(14, 2);
    expect(await usage.usageOf(userId)).toMatchObject({ trialAvailable: false });
    expect(await usage.reserve(vehicleId, 'commands')).toBeNull();
  });

  it('gives one trial per person and per car, also after the account was deleted', async () => {
    await keys.enableTelemetry(vehicleId, true);
    await endTrial();
    const secondCar = await insertCar(userId);
    expect(await keys.enableTelemetry(secondCar, true)).toMatchObject({ teslaAccepted: false, reason: 'plan_required' });

    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    userId = await insertUser();
    const sameCar = await insertCar(userId, vin);
    calls.length = 0;
    expect(await usage.usageOf(userId)).toMatchObject({ trialAvailable: false });
    expect(await keys.enableTelemetry(sameCar, true)).toMatchObject({ teslaAccepted: false, reason: 'plan_required' });
    expect(calls).toHaveLength(0);
  });

  it('stops the stream once when the trial ends and resumes it right after a payment', async () => {
    await keys.enableTelemetry(vehicleId, true);
    expect(await usage.outdatedConfigs(userId)).toEqual([]);
    await endTrial();
    expect(await usage.reserve(vehicleId, 'commands')).toBe('plan_required');
    await keys.syncOwner(userId);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE' });
    expect(await usage.outdatedConfigs(userId)).toEqual([]);

    await grantPro(pool, userId);
    expect(await subscriptions.effective(userId)).toMatchObject({ plan: 'PRO', trial: false });
    await keys.syncOwner(userId);
    expect(calls.at(-1)).toMatchObject({ method: 'POST' });
    expect(await usage.outdatedConfigs(userId)).toEqual([]);
    // A lapsed subscription does not bring a trial.
    await endTrial();
    expect(await usage.modeFor(vehicleId)).toBe('OFF');
  });

  it('a paid plan takes precedence over a running trial', async () => {
    await keys.enableTelemetry(vehicleId, true);
    await grantPro(pool, userId);
    expect(await subscriptions.effective(userId)).toMatchObject({ plan: 'PRO', trial: false });
  });

  it('counts commands and wake-ups per person and never passes a limit, even in parallel', async () => {
    await grantPro(pool, userId);
    const secondCar = await insertCar(userId);
    expect(await usage.reserve(vehicleId, 'commands')).toBeNull();
    await setUsed('commands', 497);
    const answers = await Promise.all(Array.from({ length: 10 }, (_, i) => usage.reserve(i % 2 ? vehicleId : secondCar, 'commands')));
    expect(answers.filter((answer) => answer === null)).toHaveLength(3);
    expect(answers.filter((answer) => answer === 'command_limit_reached')).toHaveLength(7);
    expect(await usage.reserve(vehicleId, 'wakes')).toBeNull();
    await setUsed('wakes', 40);
    expect(await usage.reserve(vehicleId, 'wakes')).toBe('wake_limit_reached');
    expect((await usage.usageOf(userId))!.usage).toEqual({ commands: { used: 500, limit: 500 }, wakes: { used: 40, limit: 40 } });
    // A new month starts empty.
    await pool.query(`UPDATE tesla_usage SET month = month - interval '1 month' WHERE user_id = $1`, [userId]);
    expect(await usage.reserve(vehicleId, 'commands')).toBeNull();
  });

  it('stops commands for everyone just below the monthly budget', async () => {
    await grantPro(pool, userId);
    expect(await usage.reserve(vehicleId, 'wakes')).toBeNull();
    expect(await meteredBy(pool, 0.000001).reserve(vehicleId, 'commands')).toBe('service_budget_reached');
  });

  it('counts streamed signals and switches to the light config when they are used up', async () => {
    await keys.enableTelemetry(vehicleId, true);
    expect(wantedFields()).toContain('VehicleSpeed');
    const ingestion = new TelemetryIngestionService(
      loadTeslaConfig({ NODE_ENV: 'test' }), new PostgresTelemetryRepository(pool), new InMemoryVehicleStateCache(), usage,
    );
    const record = (seconds: number, data: unknown[]) => ({
      id: String(seconds), recordType: 'V' as const,
      payload: JSON.stringify({ vin, createdAt: new Date(Date.now() - 60_000 + seconds * 1000).toISOString(), data }),
    });
    await ingestion.ingestBatch([
      record(1, [{ key: 'Odometer', value: { doubleValue: 10 } }, { key: 'BatteryLevel', value: { doubleValue: 50 } }]),
      record(2, [{ key: 'Odometer', value: { doubleValue: 11 } }]),
    ]);
    const signals = async () => Number((await pool.query('SELECT signals FROM tesla_usage WHERE user_id = $1', [userId])).rows[0].signals);
    expect(await signals()).toBe(3);

    await setUsed('signals', 120_000);
    await keys.syncOwner(userId);
    expect(wantedFields()).not.toContain('VehicleSpeed');
    expect(await usage.outdatedConfigs(userId)).toEqual([]);
    await setUsed('signals', 0);
    expect(await usage.modeFor(vehicleId)).toBe('FULL');
  });

  it('stops the stream before an account is deleted, and queues a retry when Tesla does not answer', async () => {
    const api = new AccountController(new PostgresUsersStore(pool), entitlementsFor('FREE'), new PostgresAccountExportStore(pool), keys, {} as never);
    await keys.enableTelemetry(vehicleId, true);
    await api.delete(userId);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE' });
    expect((await pool.query('SELECT 1 FROM pending_telemetry_disconnects WHERE vin = $1', [vin])).rowCount).toBe(0);

    const retryVin = testId('ITEST');
    userId = await insertUser();
    vehicleId = await insertCar(userId, retryVin);
    await keys.enableTelemetry(vehicleId, true);
    teslaStatus = 503;
    await api.delete(userId);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE' });
    expect((await pool.query('SELECT 1 FROM users WHERE id = $1', [userId])).rowCount).toBe(0);
    expect((await pool.query('SELECT 1 FROM pending_telemetry_disconnects WHERE vin = $1', [retryVin])).rowCount).toBe(1);

    // Once Tesla recovers and the retry window passes, the hourly sweep removes the stream and clears the row.
    teslaStatus = 200;
    calls.length = 0;
    keys.clock = () => Date.now() + 20 * 60_000;
    await keys.syncOutdated();
    const retryCalls = calls.filter((call) => call.url.includes(retryVin));
    expect(retryCalls).toHaveLength(1);
    expect(retryCalls[0]).toMatchObject({ method: 'DELETE' });
    expect((await pool.query('SELECT 1 FROM pending_telemetry_disconnects WHERE vin = $1', [retryVin])).rowCount).toBe(0);

    // If a new owner connects the same VIN before a pending retry runs, the stale queue row is dropped safely.
    const reregVin = testId('ITEST');
    userId = await insertUser();
    vehicleId = await insertCar(userId, reregVin);
    await keys.enableTelemetry(vehicleId, true);
    teslaStatus = 503;
    await api.delete(userId);
    expect((await pool.query('SELECT 1 FROM pending_telemetry_disconnects WHERE vin = $1', [reregVin])).rowCount).toBe(1);

    const nextOwner = await insertUser();
    await insertCar(nextOwner, reregVin);
    teslaStatus = 200;
    calls.length = 0;
    keys.clock = () => Date.now() + 40 * 60_000;
    await keys.retryPendingDisconnects();
    expect(calls).toHaveLength(0);
    expect((await pool.query('SELECT 1 FROM pending_telemetry_disconnects WHERE vin = $1', [reregVin])).rowCount).toBe(0);
  });

  it('asks again only hours later after Tesla refused a config', async () => {
    await keys.enableTelemetry(vehicleId, true);
    await endTrial();
    teslaStatus = 403;
    await keys.syncOwner(userId);
    expect(await usage.outdatedConfigs()).not.toContain(vehicleId);
    await pool.query(`UPDATE vehicles SET telemetry_config_failed_at = now() - interval '7 hours' WHERE id = $1`, [vehicleId]);
    expect(await usage.outdatedConfigs()).toContain(vehicleId);
  });

  it('starts the trial of a car that was already streaming before this release', async () => {
    await pool.query('UPDATE vehicles SET telemetry_enabled = TRUE, telemetry_has_location = FALSE WHERE id = $1', [vehicleId]);
    expect(await usage.outdatedConfigs()).toContain(vehicleId);
    await keys.syncTelemetryConfig(vehicleId);
    expect(await subscriptions.effective(userId)).toMatchObject({ trial: true });
  });

  it('stops counting requests someone repeats, but still lets the service stop a stream', async () => {
    await usage.reserveRequest(userId);
    await pool.query('UPDATE tesla_usage SET requests = 300 WHERE user_id = $1', [userId]);
    expect(await keys.enableTelemetry(vehicleId, true)).toMatchObject({ reason: 'request_limit_reached' });
    expect(await usage.reserveRequestFor(vehicleId, { limited: false })).toBe(true);
  });
});
