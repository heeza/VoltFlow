import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AlertInboxController } from '../../src/modules/alerts/alert-inbox.controller';
import { PostgresAlertInbox } from '../../src/modules/alerts/alert-inbox.store';
import { PostgresChargeHistoryStore } from '../../src/modules/charging/charge-history.repository';
import { ChargeHistoryService } from '../../src/modules/charging/charge-history.service';
import { PostgresDrivesStore } from '../../src/modules/drives/drives.repository';
import { DrivesService } from '../../src/modules/drives/drives.service';
import type { Outcome, PendingAlert } from '../../src/modules/notifications/notification.store';
import { NotificationsController } from '../../src/modules/notifications/notifications.controller';
import { PostgresNotificationStore } from '../../src/modules/notifications/postgres-notification.store';
import { PushDispatchWorker } from '../../src/modules/notifications/push-dispatch.worker';
import { EntitlementService } from '../../src/modules/subscriptions/entitlement.service';
import { PostgresSubscriptionsStore } from '../../src/modules/subscriptions/subscriptions.store';
import type { VirtualKeyService } from '../../src/modules/tesla/virtual-key/virtual-key.service';
import { AccountController } from '../../src/modules/users/account.controller';
import { PostgresAccountExportStore } from '../../src/modules/users/account-export.store';
import { PostgresUsersStore } from '../../src/modules/users/users.store';
import { NestFactory } from '@nestjs/core';
import { randomBytes } from 'crypto';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { signAccessToken } from '../../src/modules/auth/access-token';
import { grantPro, probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

// Sentinels that must never appear in a backup.
const SECRETS = {
  teslaToken: 'itest-tesla-token-ciphertext', teslaSub: testId('itest-sub-'), push: testId('itest-push-token-'),
  refresh: testId('itest-refresh-hash-'), tempKey: testId('itest-temp-key-token-'), fcm: testId('itest-fcm-'),
  authSubject: testId('itest-auth-subject-'), guestIp: '203.0.113.77', purchase: testId('itest-purchase-'),
};

describe.skipIf(!reachable)('Pro features and the Free alert limit against Postgres', () => {
  const freeUser = randomUUID();
  const proUser = randomUUID();
  const sellerFiller = randomUUID();
  let pool: Pool;
  let entitlements: EntitlementService;
  let freeVehicle: string;
  let proVehicle: string;

  async function createVehicle(userId: string, vin = testId('ITEST')): Promise<string> {
    await pool.query(
      `INSERT INTO users (id, email, auth_provider, auth_subject, fcm_tokens) VALUES ($1, $2, 'itest', $3, $4)`,
      [userId, `${testId('itest-')}@example.invalid`, `${SECRETS.authSubject}-${userId}`, JSON.stringify([SECRETS.fcm])],
    );
    const account = await pool.query<{ id: string }>(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [userId, SECRETS.teslaSub, Buffer.from(SECRETS.teslaToken)],
    );
    const vehicle = await pool.query<{ id: string }>(
      `INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, battery_capacity_kwh) VALUES ($1, $2, $3, 75) RETURNING id`,
      [account.rows[0].id, vin, Math.floor(Math.random() * 1_000_000_000)],
    );
    return vehicle.rows[0].id;
  }

  async function insertAlert(vehicleId: string, type: string, daysAgo: number, metadata: object | null = null) {
    await pool.query(
      `INSERT INTO alert_events (vehicle_id, alert_type, severity, title, body, metadata, created_at, push_status)
       VALUES ($1, $2, 'WARNING', 't', 'b', $3, NOW() - $4 * INTERVAL '1 day', 'sent')`,
      [vehicleId, type, metadata, daysAgo],
    );
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    entitlements = new EntitlementService(new PostgresSubscriptionsStore(pool));
    freeVehicle = await createVehicle(freeUser);
    proVehicle = await createVehicle(proUser);
    await grantPro(pool, proUser);
    await pool.query(`UPDATE subscriptions SET store_purchase_id = $2, store_provider = 'apple' WHERE user_id = $1`,
      [proUser, SECRETS.purchase]);
  });

  afterAll(async () => {
    if (!pool) return;
    try {
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[freeUser, proUser, sellerFiller]]);
    } finally {
      await pool.end();
    }
  });

  it('suppresses the second safety type for Free and switches type with the preference', async () => {
    const store = new PostgresNotificationStore(pool);
    await store.register(freeUser, { platform: 'ios', pushToken: SECRETS.push });
    const outcomes = new Map<string, Outcome>();
    const queue: PendingAlert[] = [];
    // Claim is global; feed this test's alerts directly and read real preferences and plans.
    Object.assign(store, { claim: async () => queue.shift(), finish: async (id: string, o: Outcome) => void outcomes.set(id, o) });
    const send = vi.fn(async () => 'sent' as const);
    const worker = new PushDispatchWorker(store, { ios: { send }, android: { send } }, entitlements);
    const alert = (userId: string, type: string) =>
      ({ id: `${userId}:${type}`, userId, vehicleId: freeVehicle, type, severity: 'WARNING', title: 't', body: 'b' });
    vi.stubEnv('PUSH_ENABLED', 'true');
    try {
      queue.push(alert(freeUser, 'PHANTOM_DRAIN'), alert(freeUser, 'UNPLUGGED_REMINDER'), alert(proUser, 'UNPLUGGED_REMINDER'));
      await worker.tick();
      expect(Object.fromEntries(outcomes)).toEqual({
        [`${freeUser}:PHANTOM_DRAIN`]: 'sent', [`${freeUser}:UNPLUGGED_REMINDER`]: 'suppressed',
        [`${proUser}:UNPLUGGED_REMINDER`]: 'no_devices',
      });

      const api = new NotificationsController(store, entitlements);
      await expect(api.put(freeUser, { types: { PHANTOM_DRAIN: true, UNPLUGGED_REMINDER: true } }))
        .rejects.toMatchObject({ status: 402, response: { feature: 'safetyAlertTypes', limit: 1 } });
      await api.put(freeUser, { types: { PHANTOM_DRAIN: false } });
      outcomes.clear();
      queue.push(alert(freeUser, 'PHANTOM_DRAIN'), alert(freeUser, 'UNPLUGGED_REMINDER'));
      await worker.tick();
      expect([...outcomes.values()]).toEqual(['suppressed', 'sent']);
      await expect(api.put(proUser, { types: { PHANTOM_DRAIN: true, UNPLUGGED_REMINDER: true } })).resolves.toBeTruthy();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('analyzes the alert window for Pro from stored metadata and refuses Free', async () => {
    await insertAlert(proVehicle, 'PHANTOM_DRAIN', 2, { rate_pct_per_hour: 1.2, drop_pct: 6 });
    await insertAlert(proVehicle, 'PHANTOM_DRAIN', 5, { rate_pct_per_hour: 0.8, drop_pct: 4 });
    await insertAlert(proVehicle, 'UNPLUGGED_REMINDER', 1, { soc: 30 });
    await insertAlert(proVehicle, 'PHANTOM_DRAIN', 200, { rate_pct_per_hour: 9, drop_pct: 40 });
    const inbox = new PostgresAlertInbox(pool);
    await expect(new AlertInboxController(inbox, entitlements).analysis(freeUser, freeVehicle, undefined))
      .rejects.toMatchObject({ status: 402 });
    const result = await new AlertInboxController(inbox, entitlements).analysis(proUser, proVehicle, '90');
    expect(result).toMatchObject({
      totals: { PHANTOM_DRAIN: 2, UNPLUGGED_REMINDER: 1 },
      phantomDrain: { count: 2, avgRatePctPerHour: 1, maxRatePctPerHour: 1.2, totalDropPct: 10 },
      unpluggedReminder: { count: 1 }, truncated: false,
    });
    expect(result.lastByType.UNPLUGGED_REMINDER).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });

  it('splits the monthly report by TOU band and exports charges and drives as CSV', async () => {
    const bands = [
      { touBand: 'OFF_PEAK', hourKst: 1, billedKwh: 8, unitPriceKrw: 200, costKrw: 1600 },
      { touBand: 'ON_PEAK', hourKst: 11, billedKwh: 2, unitPriceKrw: 300, costKrw: 600 },
    ];
    await pool.query(
      `INSERT INTO charges (vehicle_id, started_at, ended_at, charge_type, status, energy_added_kwh, energy_billed_kwh,
         total_cost_krw, gas_savings_krw, cost_breakdown)
       VALUES ($1, '2026-03-10T00:00:00Z', '2026-03-10T02:00:00Z', 'AC_SLOW', 'COMPLETED', 9, 10, 2200, 5000, $2)`,
      [proVehicle, JSON.stringify({ bands })],
    );
    await pool.query(
      `INSERT INTO drives (vehicle_id, started_at, ended_at, distance_km, start_soc, end_soc, status)
       VALUES ($1, '2026-03-11T00:00:00Z', '2026-03-11T01:00:00Z', 40, 80, 70, 'COMPLETED')`,
      [proVehicle],
    );
    const charges = new ChargeHistoryService(new PostgresChargeHistoryStore(pool), entitlements);
    await expect(charges.monthlySummary(freeUser, freeVehicle, '2026-03')).rejects.toMatchObject({ status: 402 });
    const summary = await charges.monthlySummary(proUser, proVehicle, '2026-03');
    expect(summary.touBands).toEqual({
      light: { billedKwh: 8, costKrw: 1600 }, mid: { billedKwh: 0, costKrw: 0 },
      peak: { billedKwh: 2, costKrw: 600 }, flat: { billedKwh: 0, costKrw: 0 },
    });
    expect(summary).toMatchObject({ totalCostKrw: 2200, gasSavingsKrw: 5000, shareCard: { gasSavingsKrw: 5000 } });

    const range = { from: '2026-03-01T00:00:00.000Z', to: '2026-04-01T00:00:00.000Z' };
    await expect(charges.exportCsv(freeUser, freeVehicle, range)).rejects.toMatchObject({ status: 402 });
    const chargeCsv = (await charges.exportCsv(proUser, proVehicle, range)).trimEnd().split('\r\n');
    expect(chargeCsv).toHaveLength(2);
    expect(chargeCsv[1]).toMatch(/^2026-03-10T00:00:00.000Z,2026-03-10T02:00:00.000Z,AC_SLOW,9,10,/);
    const drives = new DrivesService(new PostgresDrivesStore(pool), entitlements);
    const driveCsv = (await drives.exportCsv(proUser, proVehicle, range)).trimEnd().split('\r\n');
    expect(driveCsv[1]).toBe('2026-03-11T00:00:00.000Z,2026-03-11T01:00:00.000Z,60,40,80,70,10,7.5,187.5,,,,,');
  });

  it('backs up the Pro account without any token, hash or guest log and refuses Free', async () => {
    const family = randomUUID();
    await pool.query('INSERT INTO user_refresh_families (id, user_id) VALUES ($1, $2)', [family, proUser]);
    await pool.query(`INSERT INTO user_refresh_tokens (token_hash, family_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 day')`,
      [SECRETS.refresh, family]);
    await new PostgresNotificationStore(pool).register(proUser, { platform: 'android', pushToken: `${SECRETS.push}-pro` });
    await pool.query(
      `INSERT INTO temporary_keys (vehicle_id, created_by, access_token, label, allowed_scopes, expires_at, usage_logs)
       VALUES ($1, $2, $3, '가족', ARRAY['honk'], NOW() + INTERVAL '1 day', $4)`,
      [proVehicle, proUser, SECRETS.tempKey, JSON.stringify([{ ip: SECRETS.guestIp, command: 'honk' }])],
    );
    await pool.query(`INSERT INTO user_saved_locations (user_id, name, location_type, location)
      VALUES ($1, '집', 'HOME', ST_SetSRID(ST_MakePoint(127, 37.5), 4326)::geography)`, [proUser]);
    await pool.query(`INSERT INTO automation_rules (vehicle_id, name, trigger_type, trigger_config, conditions, actions)
      VALUES ($1, '밤 충전', 'SCHEDULE', '{}', '[]', '[]')`, [proVehicle]);
    await pool.query(`INSERT INTO battery_health_snapshots
      (vehicle_id, recorded_date, odometer_km, estimated_capacity_kwh, soh_percent, range_based_full_range_km)
      VALUES ($1, '2026-03-10', 15000, 72.5, 96.7, 480), ($1, '2026-03-11', 15040, 72.4, 96.5, NULL),
             ($2, '2026-03-11', 9000, 74, 98, NULL)`, [proVehicle, freeVehicle]);
    // A sold car stays in the seller's history with a retired VIN.
    const retired = await createVehicle(sellerFiller, testId('SOLD'));
    await pool.query(`UPDATE vehicles SET tesla_account_id = (SELECT tesla_account_id FROM vehicles WHERE id = $1),
      vin = vin || '#retired:' || id WHERE id = $2`, [proVehicle, retired]);

    const api = new AccountController(new PostgresUsersStore(pool), entitlements, new PostgresAccountExportStore(pool), {} as VirtualKeyService, {} as never);
    await expect(api.export(freeUser)).rejects.toMatchObject({ status: 402, response: { feature: 'dataBackup' } });
    const backup = await api.export(proUser);
    const json = JSON.stringify(backup);
    for (const [name, secret] of Object.entries(SECRETS)) expect(json, name).not.toContain(secret);
    expect(json).not.toContain('#retired');
    expect(backup.profile).toMatchObject({ id: proUser, authProvider: 'itest', plan: 'PRO' });
    expect(backup.vehicles).toHaveLength(2);
    expect(backup.vehicles.find((v) => v.id === retired)).toMatchObject({ retired: true });
    expect(backup).toMatchObject({ truncated: [], notificationPreferences: { types: { PHANTOM_DRAIN: true, UNPLUGGED_REMINDER: true }, quietHours: null } });
    expect(backup.temporaryKeys).toEqual([expect.objectContaining({ label: '가족', allowedScopes: ['honk'], usageCount: 1 })]);
    expect(backup.savedLocations).toEqual([expect.objectContaining({ name: '집', lat: 37.5, lng: 127 })]);
    expect(backup.automationRules).toHaveLength(1);
    expect(backup.alertEvents.length).toBeGreaterThanOrEqual(4);
    expect(backup.drives).toEqual([expect.objectContaining({ distanceKm: 40, startedAt: '2026-03-11T00:00:00.000Z' })]);
    expect(backup.batteryHealth).toEqual([
      { vehicleId: proVehicle, recordedDate: '2026-03-11', odometerKm: 15040, estimatedCapacityKwh: 72.4,
        sohPercent: 96.5, peerPercentile: null, peerCohortSize: null, rangeBasedFullRangeKm: null },
      expect.objectContaining({ recordedDate: '2026-03-10', sohPercent: 96.7, rangeBasedFullRangeKm: 480 }),
    ]);
    expect(backup.charges).toEqual([expect.objectContaining({ totalCostKrw: 2200, energyBilledKwh: 10 })]);
  });

  it('serves the key page and the downloads over HTTP with attachment headers, a BOM and 402 for Free', async () => {
    const secret = randomBytes(32).toString('hex');
    vi.stubEnv('VOLTFLOW_AUTH_SECRET', secret);
    vi.stubEnv('VOLTFLOW_AUTH_ISSUER', '');
    vi.stubEnv('TESLA_PERSISTENCE', 'postgres');
    vi.stubEnv('DATABASE_URL', DATABASE_URL!);
    const app = await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false });
    try {
      configureApp(app);
      await app.listen(0);
      const address = app.getHttpServer().address();
      const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/api/v1`;
      const get = (userId: string, path: string) =>
        fetch(base + path, { headers: { Authorization: `Bearer ${signAccessToken({ userId }, secret)}` } });

      const csv = await get(proUser, `/vehicles/${proVehicle}/drives/export.csv?from=2026-03-01&to=2026-04-01`);
      expect(csv.status).toBe(200);
      expect(csv.headers.get('content-type')).toBe('text/csv; charset=utf-8');
      expect(csv.headers.get('content-disposition')).toBe('attachment; filename="voltflow-drives.csv"');
      expect(new Uint8Array(await csv.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
      const charges = await get(proUser, `/vehicles/${proVehicle}/charges/export.csv?from=2026-03-01&to=2026-04-01`);
      expect((await charges.text()).split('\r\n')).toHaveLength(3);
      expect((await get(proUser, `/vehicles/${proVehicle}/charges/export.csv?from=2024-01-01&to=2026-01-01`)).status).toBe(400);
      expect((await get(proUser, `/vehicles/${freeVehicle}/drives/export.csv`)).status).toBe(404);

      const page = await fetch(base.replace('/api/v1', '/k/any-token'));
      expect(page.status).toBe(200);
      expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(page.headers.get('referrer-policy')).toBe('no-referrer');
      expect(page.headers.get('cache-control')).toBe('no-store');
      expect(await page.text()).not.toContain('any-token');

      const backup = await get(proUser, '/me/export');
      expect(backup.status).toBe(200);
      expect(backup.headers.get('content-disposition')).toBe('attachment; filename="voltflow-backup.json"');
      expect((await backup.json()).format).toBe('voltflow-backup');
      expect((await get(proUser, `/vehicles/${proVehicle}/alerts/analysis?days=366`)).status).toBe(400);
      expect((await get(proUser, `/vehicles/${proVehicle}/alerts/analysis`)).status).toBe(200);

      for (const path of ['/me/export', `/vehicles/${freeVehicle}/alerts/analysis`, `/vehicles/${freeVehicle}/drives/export.csv`,
        `/vehicles/${freeVehicle}/charges/export.csv`, `/vehicles/${freeVehicle}/charges/monthly-summary?month=2026-03`]) {
        const response = await get(freeUser, path);
        expect(response.status, path).toBe(402);
        expect(await response.json(), path).toMatchObject({ error: 'plan_limit' });
      }
    } finally {
      await app.close();
      vi.unstubAllEnvs();
    }
  });
});
