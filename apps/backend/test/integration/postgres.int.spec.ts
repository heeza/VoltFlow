import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ChargeCostService } from '../../src/modules/charging/charge-cost.service';
import { PostgresChargeSettlementStore } from '../../src/modules/charging/charge-settlement.repository';
import { ChargeSettlementService } from '../../src/modules/charging/charge-settlement.service';
import { PostgresTeslaAccountRepository } from '../../src/modules/tesla/oauth/tesla-account.repository';
import { InMemoryVehicleStateCache, TelemetryIngestionService } from '../../src/modules/tesla/telemetry/telemetry-ingestion.service';
import { PostgresTelemetryRepository } from '../../src/modules/tesla/telemetry/telemetry.repository';
import type { StreamEntry } from '../../src/modules/tesla/telemetry/telemetry-stream';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
import { probePostgres, requireOrSkip, testId } from './helpers';
import { unmetered } from '../tesla-usage.fixture';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const BASE_MS = Date.now() - 3_600_000;
const at = (offsetSeconds: number) => new Date(BASE_MS + offsetSeconds * 1000).toISOString();

describe.skipIf(!reachable)('Postgres integration (docker-compose TimescaleDB)', () => {
  let pool: Pool;
  const userId = randomUUID();
  const vin = testId('ITEST');
  let accountId: string;
  let vehicleId: string;

  const vehicleEntry = (offsetSeconds: number, signals: Record<string, unknown>): StreamEntry => ({
    id: `itest-${offsetSeconds}`,
    payload: JSON.stringify({ vin, createdAt: at(offsetSeconds), ...signals }),
    recordType: 'V',
  });

  const alertEntry = (endedAt: string | null): StreamEntry => ({
    id: `itest-alert-${endedAt ?? 'open'}`,
    payload: JSON.stringify({
      alerts: [{ name: 'ITEST_a001', audiences: ['Customer'], startedAt: at(5), endedAt }],
      createdAt: at(60),
      vin,
    }),
    recordType: 'alerts',
  });

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, $3, 'AGREED')", [
      userId,
      `${testId('itest-')}@example.invalid`,
      'itest',
    ]);
    const accounts = new PostgresTeslaAccountRepository(pool);
    const stored = await accounts.upsert({
      userId,
      teslaUserSub: testId('sub-'),
      region: 'na',
      accessTokenEnc: Buffer.from('itest-access-ciphertext'),
      refreshTokenEnc: Buffer.from('itest-refresh-ciphertext'),
      tokenExpiresAt: new Date(Date.now() + 3_600_000),
    });
    accountId = stored.id;
    const vehicle = await pool.query(
      'INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id) VALUES ($1, $2, $3) RETURNING id',
      [accountId, vin, Math.floor(Math.random() * 1_000_000_000)],
    );
    vehicleId = vehicle.rows[0].id as string;
  });

  afterAll(async () => {
    // ON DELETE CASCADE removes tesla_accounts, vehicles, samples, drives, charges and alerts of this user only.
    if (pool) {
      await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
      await pool.end();
    }
  });

  it('has the schema and the live-integration unique indexes applied', async () => {
    const tables = await pool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [['users', 'tesla_accounts', 'vehicles', 'telemetry_samples', 'drives', 'charges', 'alert_events']],
    );
    expect(tables.rows.map((row) => row.table_name).sort()).toEqual(
      ['alert_events', 'charges', 'drives', 'telemetry_samples', 'tesla_accounts', 'users', 'vehicles'],
    );
    const indexes = await pool.query(
      `SELECT indexname FROM pg_indexes WHERE indexname = ANY($1)`,
      [['uq_tesla_accounts_user_sub', 'uq_alert_events_dedupe']],
    );
    // Missing on a volume created before 02-tesla-live.sql: psql "$DATABASE_URL" -f infra/db/init/02-tesla-live.sql
    expect(indexes.rows.map((row) => row.indexname).sort()).toEqual(['uq_alert_events_dedupe', 'uq_tesla_accounts_user_sub']);
  });

  it('upserts one Tesla account per (user, tesla sub) and stores only ciphertext', async () => {
    const accounts = new PostgresTeslaAccountRepository(pool);
    const first = await accounts.findById(accountId);
    expect(first?.userId).toBe(userId);

    const again = await accounts.upsert({
      userId,
      teslaUserSub: first!.teslaUserSub,
      region: 'eu',
      accessTokenEnc: Buffer.from('itest-access-ciphertext-2'),
      refreshTokenEnc: Buffer.from('itest-refresh-ciphertext-2'),
      tokenExpiresAt: new Date(Date.now() + 7_200_000),
    });
    expect(again.id).toBe(accountId);
    const count = await pool.query('SELECT count(*)::int AS n FROM tesla_accounts WHERE user_id = $1', [userId]);
    expect(count.rows[0].n).toBe(1);
    const reread = await accounts.findById(accountId);
    expect(reread?.region).toBe('eu');
    expect(reread?.accessTokenEnc.toString()).toBe('itest-access-ciphertext-2');
  });

  it('writes a drive, a charge and telemetry samples from one batch, then settles the charge in KRW', async () => {
    const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
    const ingestion = new TelemetryIngestionService(config, new PostgresTelemetryRepository(pool), new InMemoryVehicleStateCache(), unmetered);

    const outcomes = await ingestion.ingestBatch([
      vehicleEntry(0, { Gear: 'D', Odometer: 1000, BatteryLevel: 80 }),
      vehicleEntry(10, { Gear: 'D', Odometer: 1000.5, BatteryLevel: 80 }),
      vehicleEntry(20, { Gear: 'P', Odometer: 1000.8, BatteryLevel: 79 }),
      // 3 minutes after the first P: the park hold (2 min) is over, so the drive completes.
      vehicleEntry(200, { Gear: 'P', Odometer: 1000.8, BatteryLevel: 79 }),
      vehicleEntry(210, { ChargeState: 'Charging', ACChargingEnergyIn: 1.5, BatteryLevel: 79 }),
      vehicleEntry(400, { ChargeState: 'Complete', ACChargingEnergyIn: 10.5, BatteryLevel: 85 }),
    ]);
    expect(outcomes).toEqual(['stored', 'stored', 'stored', 'stored', 'stored', 'stored']);

    const samples = await pool.query('SELECT count(*)::int AS n FROM telemetry_samples WHERE vehicle_id = $1', [vehicleId]);
    expect(samples.rows[0].n).toBe(6);

    const drives = await pool.query('SELECT status, distance_km FROM drives WHERE vehicle_id = $1', [vehicleId]);
    expect(drives.rows).toHaveLength(1);
    expect(drives.rows[0].status).toBe('COMPLETED');
    expect(Number(drives.rows[0].distance_km)).toBeCloseTo(0.8, 1);

    const charges = await pool.query('SELECT id, status, energy_added_kwh, total_cost_krw FROM charges WHERE vehicle_id = $1', [vehicleId]);
    expect(charges.rows).toHaveLength(1);
    expect(charges.rows[0].status).toBe('COMPLETED');
    expect(Number(charges.rows[0].energy_added_kwh)).toBeCloseTo(10.5, 2);
    expect(charges.rows[0].total_cost_krw).toBeNull();

    // Settle only this vehicle's charge: settlePending() would also touch other rows in a shared dev DB.
    const store = new PostgresChargeSettlementStore(pool);
    const service = new ChargeSettlementService(new ChargeCostService(), store, { currentGasolinePriceKrw: async () => 1680 });
    const mine = (await store.findUnsettledCharges(10_000)).filter((candidate) => candidate.vehicleId === vehicleId);
    expect(mine).toHaveLength(1);
    const outcome = await service.settleCharge(mine[0]);
    expect(outcome.status).toBe('settled');

    const settled = await pool.query('SELECT total_cost_krw, cost_breakdown FROM charges WHERE id = $1', [charges.rows[0].id]);
    expect(settled.rows[0].total_cost_krw).toBeGreaterThan(0);
    expect(settled.rows[0].cost_breakdown.needsReview).toBe(true); // no location: flagged fallback tariff
  });

  it('keeps alert upserts idempotent and records the end time on the same row', async () => {
    const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
    const ingestion = new TelemetryIngestionService(config, new PostgresTelemetryRepository(pool), new InMemoryVehicleStateCache(), unmetered);

    expect(await ingestion.ingestBatch([alertEntry(null)])).toEqual(['alerts']);
    expect(await ingestion.ingestBatch([alertEntry(null)])).toEqual(['alerts']);
    let rows = await pool.query('SELECT metadata FROM alert_events WHERE vehicle_id = $1', [vehicleId]);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].metadata.ended_at ?? null).toBeNull();

    expect(await ingestion.ingestBatch([alertEntry(at(300))])).toEqual(['alerts']);
    rows = await pool.query('SELECT metadata FROM alert_events WHERE vehicle_id = $1', [vehicleId]);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].metadata.ended_at).toBeTruthy();
  });

  it('maps telemetry for an unknown VIN to "unmapped" without writing rows', async () => {
    const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
    const ingestion = new TelemetryIngestionService(config, new PostgresTelemetryRepository(pool), new InMemoryVehicleStateCache(), unmetered);
    const outcomes = await ingestion.ingestBatch([
      { id: 'itest-unknown', payload: JSON.stringify({ vin: testId('NOVIN'), createdAt: at(0), Gear: 'D' }), recordType: 'V' },
    ]);
    expect(outcomes).toEqual(['unmapped']);
  });
});
