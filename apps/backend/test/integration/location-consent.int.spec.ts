import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PostgresSafetyAlertStore } from '../../src/modules/alerts/safety-alert.repository';
import { PostgresAutomationStore } from '../../src/modules/automation/automation.repository';
import { PostgresChargeSettlementStore } from '../../src/modules/charging/charge-settlement.repository';
import { LocationConsentService } from '../../src/modules/location-consent/location-consent.service';
import { LOG_LOCATION_USE_SQL } from '../../src/modules/location-consent/location-use-sql';
import { LocationConsentStore } from '../../src/modules/location-consent/location-consent.store';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
import { InMemoryVehicleStateCache, TelemetryIngestionService } from '../../src/modules/tesla/telemetry/telemetry-ingestion.service';
import { PostgresTelemetryRepository } from '../../src/modules/tesla/telemetry/telemetry.repository';
import type { VirtualKeyService } from '../../src/modules/tesla/virtual-key/virtual-key.service';
import { VehicleStateService } from '../../src/modules/vehicles/vehicle-state.service';
import { probePostgres, requireOrSkip, testId } from './helpers';
import { unmetered } from '../tesla-usage.fixture';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const PLACE = { latitude: 37.5665, longitude: 126.978 };
const START = Date.now() - 3_600_000;

describe.skipIf(!reachable)('Location consent against Postgres', () => {
  let pool: Pool;
  let userId: string;
  let vehicleId: string;
  let vin: string;
  let cache: InMemoryVehicleStateCache;
  let telemetry: PostgresTelemetryRepository;
  let ingestion: TelemetryIngestionService;
  let store: LocationConsentStore;
  let consent: LocationConsentService;
  let sweeps: number;
  const users: string[] = [];

  beforeAll(() => { pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' }); });
  afterAll(async () => {
    await pool?.query('DELETE FROM users WHERE id = ANY($1)', [users]);
    await pool?.end();
  });

  beforeEach(async () => {
    userId = randomUUID();
    vin = testId('ITEST');
    sweeps = 0;
    users.push(userId);
    await pool.query(`INSERT INTO users (id, email, auth_provider) VALUES ($1, $2, 'itest')`, [userId, `${testId('itest-')}@example.invalid`]);
    vehicleId = (await pool.query(
      `WITH a AS (INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
         VALUES ($1, $2, '\\x00', '\\x00', now()) RETURNING id)
       INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, display_name, telemetry_enabled) SELECT id, $3, 1, '붕붕이', TRUE FROM a RETURNING id`,
      [userId, testId('sub-'), vin],
    )).rows[0].id;
    cache = new InMemoryVehicleStateCache();
    telemetry = new PostgresTelemetryRepository(pool);
    ingestion = new TelemetryIngestionService(loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' }), telemetry, cache, unmetered);
    store = new LocationConsentStore(pool);
    const keys = { syncOutdated: async () => void (sweeps += 1) } as unknown as VirtualKeyService;
    consent = new LocationConsentService(store, telemetry, cache, keys);
  });

  const send = (seconds: number, signals: Record<string, unknown>) => ingestion.ingestBatch([{
    id: String(seconds), recordType: 'V' as const,
    payload: JSON.stringify({ vin, createdAt: new Date(START + seconds * 1000).toISOString(), Location: PLACE, ...signals }),
  }]);
  /** A finished drive, then a finished charge. */
  async function trip(from = 0) {
    await send(from, { Gear: 'D', Odometer: 1000 });
    await send(from + 60, { Gear: 'P', Odometer: 1001 });
    await send(from + 200, { Gear: 'P', Odometer: 1001 });
    await send(from + 210, { ChargeState: 'Charging', ACChargingEnergyIn: 1 });
    await send(from + 300, { ChargeState: 'Complete', ACChargingEnergyIn: 9 });
  }
  const stored = async () => (await pool.query(
    `SELECT (SELECT count(*)::int FROM telemetry_samples WHERE vehicle_id = $1) AS samples,
            (SELECT count(location)::int FROM telemetry_samples WHERE vehicle_id = $1) AS sample_places,
            (SELECT count(*)::int FROM drives WHERE vehicle_id = $1 AND distance_km = 1) AS drives,
            (SELECT count(start_location)::int + count(end_location)::int FROM drives WHERE vehicle_id = $1) AS drive_places,
            (SELECT count(*)::int FROM charges WHERE vehicle_id = $1 AND energy_added_kwh = 9) AS charges,
            (SELECT count(location)::int + count(matched_location_id)::int FROM charges WHERE vehicle_id = $1) AS charge_places,
            (SELECT count(*)::int FROM location_use_log WHERE user_id = $2) AS log`, [vehicleId, userId])).rows[0];

  it('keeps every record but no location until the owner agrees', async () => {
    expect(await consent.get(userId)).toMatchObject({ status: 'NONE', changedAt: null });
    await trip();
    expect(await stored()).toEqual({ samples: 5, sample_places: 0, drives: 1, drive_places: 0, charges: 1, charge_places: 0, log: 0 });
    expect(await cache.get(vin)).toMatchObject({ lat: null, lng: null, odometerKm: 1001 });
  });

  it('stores the location after agreeing and logs its collection without a coordinate', async () => {
    expect(await consent.change(userId, 'AGREED')).toMatchObject({ status: 'AGREED' });
    await trip();
    expect(await stored()).toMatchObject({ sample_places: 5, drive_places: 2, charge_places: 1, log: 1 });
    const page = await consent.records(userId, undefined);
    expect(page).toMatchObject({ nextCursor: null, items: [{ kind: 'COLLECT', vehicleId, vehicleName: '붕붕이', source: 'Tesla', method: 'FLEET_TELEMETRY', recipient: null }] });
    expect(JSON.stringify(page)).not.toMatch(/37\.5|126\.9/);
  });

  it('withdrawal erases every stored location and use record but keeps drives, charges and saved places', async () => {
    await consent.change(userId, 'AGREED');
    await trip();
    const place = (await pool.query(`INSERT INTO user_saved_locations (user_id, name, location_type, location)
      VALUES ($1, '집', 'HOME', ST_SetSRID(ST_MakePoint(126.978, 37.5665), 4326)) RETURNING id`, [userId])).rows[0].id;
    await pool.query('UPDATE charges SET matched_location_id = $2 WHERE vehicle_id = $1', [vehicleId, place]);
    await pool.query(`UPDATE drives SET start_address = '서울', end_address = '서울', route_polyline = 'x' WHERE vehicle_id = $1`, [vehicleId]);
    // A drive under way: its start must not come back from memory when it ends.
    await send(400, { Gear: 'D', Odometer: 1001 });

    await consent.change(userId, 'NONE');
    await consent.sweep();
    expect(await stored()).toEqual({ samples: 6, sample_places: 0, drives: 1, drive_places: 0, charges: 1, charge_places: 0, log: 0 });
    expect(await cache.get(vin)).toMatchObject({ lat: null, lng: null });
    const texts = await pool.query('SELECT count(start_address)::int + count(end_address)::int + count(route_polyline)::int AS n FROM drives WHERE vehicle_id = $1', [vehicleId]);
    expect(texts.rows[0].n).toBe(0);
    expect((await pool.query('SELECT id FROM user_saved_locations WHERE user_id = $1', [userId])).rowCount).toBe(1);
    expect((await pool.query('SELECT location_erase_until FROM users WHERE id = $1', [userId])).rows[0].location_erase_until).toBeNull();

    await send(500, { Gear: 'P', Odometer: 1002 });
    await send(700, { Gear: 'P', Odometer: 1002 });
    expect(await stored()).toMatchObject({ drives: 2, drive_places: 0, sample_places: 0 });

    const events = await pool.query('SELECT action FROM location_consent_events WHERE user_id = $1 ORDER BY id', [userId]);
    expect(events.rows.map(({ action }) => action)).toEqual(['AGREED', 'WITHDRAWN']);
  });

  it('pausing keeps what is stored, hides the current position and collects nothing until resumed', async () => {
    await consent.change(userId, 'AGREED');
    await trip();
    const states = new VehicleStateService(pool, cache);
    expect((await states.stateOf(vehicleId))?.location).toEqual({ lat: PLACE.latitude, lng: PLACE.longitude });

    await consent.change(userId, 'PAUSED');
    expect((await states.stateOf(vehicleId))?.location).toBeNull();
    await trip(1000);
    expect(await stored()).toMatchObject({ samples: 10, sample_places: 5, drive_places: 2, charge_places: 1 });

    await consent.change(userId, 'AGREED');
    await send(2000, {});
    expect(await stored()).toMatchObject({ sample_places: 6 });
  });

  it('alerts, automations and charge costs use the stored location only while it is agreed to', async () => {
    await consent.change(userId, 'AGREED');
    await trip();
    await send(400, { ChargeState: 'Disconnected', BatteryLevel: 10 });
    await pool.query(`INSERT INTO user_saved_locations (user_id, name, location_type, location, radius_meters)
      VALUES ($1, '집', 'HOME', ST_SetSRID(ST_MakePoint(126.978, 37.5665), 4326), 100)`, [userId]);
    const uses = async () => {
      const now = new Date();
      const alerts = await new PostgresSafetyAlertStore(pool).loadHomeUnpluggedSnapshots(now.toISOString(), 1000);
      const context = await new PostgresAutomationStore(pool).context(vehicleId, now);
      const charges = await new PostgresChargeSettlementStore(pool).findUnsettledCharges(1000);
      return {
        alert: alerts.some((alert) => alert.vehicleId === vehicleId),
        automation: context.locationType,
        soc: context.soc,
        chargePlace: charges.find((charge) => charge.vehicleId === vehicleId)?.lat,
      };
    };
    expect(await uses()).toEqual({ alert: true, automation: 'HOME', soc: 10, chargePlace: PLACE.latitude });
    expect((await consent.records(userId, undefined)).items.map(({ kind }) => kind)).toContain('ALERT');
    await consent.change(userId, 'PAUSED');
    expect(await uses()).toEqual({ alert: false, automation: null, soc: 10, chargePlace: null });
  });

  it('refuses to pause what was never agreed to', async () => {
    await expect(consent.change(userId, 'PAUSED')).rejects.toMatchObject({ status: 409 });
    await expect(consent.get(randomUUID())).rejects.toMatchObject({ status: 404 });
  });

  it('a withdrawal waits for a telemetry write in progress and then erases it too', async () => {
    await consent.change(userId, 'AGREED');
    const results = await Promise.all([trip(), ...Array.from({ length: 5 }, (_, i) => send(3000 + i, {})), consent.change(userId, 'NONE')]);
    expect(results).toHaveLength(7);
    await consent.sweep();
    expect(await stored()).toMatchObject({ sample_places: 0, drive_places: 0, charge_places: 0, log: 0 });
    expect(await cache.get(vin)).toMatchObject({ lat: null, lng: null });
  });

  it('brings the telemetry configs in line right after a change of mind', async () => {
    await consent.change(userId, 'AGREED');
    await consent.sweep();
    expect(sweeps).toBeGreaterThan(0);
  });

  it('keeps use records for six months, pages them by hour and logs what the owner looked at', async () => {
    await consent.change(userId, 'AGREED');
    await store.logView(userId, vehicleId);
    await store.logView(userId, null);
    await pool.query(LOG_LOCATION_USE_SQL, [[vehicleId], 'WEATHER']);
    await pool.query(
      `INSERT INTO location_use_log (user_id, vehicle_id, kind, hour, first_at, last_at, recipient)
       SELECT $1::uuid, $2::uuid, k, h, h, h + interval '10 minutes', CASE WHEN k = 'WEATHER' THEN 'Open-Meteo' END
       FROM unnest(ARRAY['COLLECT', 'WEATHER', 'AUTOMATION']) k,
            generate_series(date_trunc('hour', now()) - interval '100 hours', date_trunc('hour', now()) - interval '1 hour', '1 hour') h
       UNION ALL SELECT $1::uuid, $2::uuid, 'COLLECT', now() - interval '7 months', now(), now(), NULL`, [userId, vehicleId]);
    await consent.sweep();
    const seen = [];
    let before: string | undefined;
    for (let page = 0; page < 5; page++) {
      const { items, nextCursor } = await consent.records(userId, before);
      seen.push(...items);
      if (!nextCursor) break;
      before = nextCursor;
    }
    expect(seen).toHaveLength(302);
    expect(seen.slice(0, 2).map(({ kind }) => kind)).toEqual(['VIEW', 'WEATHER']);
    // A new provider must not rewrite who received the older locations.
    const sent = seen.filter(({ kind }) => kind === 'WEATHER').map(({ recipient }) => recipient);
    expect(sent[0]).toBe('MET Norway');
    expect(new Set(sent.slice(1))).toEqual(new Set(['Open-Meteo']));
  });
});
