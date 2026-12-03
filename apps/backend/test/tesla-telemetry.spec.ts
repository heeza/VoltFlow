import { describe, expect, it } from 'vitest';
import { MILES_TO_KM } from '../src/modules/tesla/tesla.constants';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { parseFleetTelemetryPayload, parseTeslaLocationString } from '../src/modules/tesla/telemetry/telemetry-record.mapper';
import { reduceSession } from '../src/modules/tesla/telemetry/session-state-machine';
import { InMemoryTelemetryRepository, PostgresTelemetryRepository } from '../src/modules/tesla/telemetry/telemetry.repository';
import { buildTelemetryInsert, FIND_VEHICLE_BY_REF_SQL } from '../src/modules/tesla/telemetry/telemetry-sql';
import { InMemoryVehicleStateCache, TelemetryIngestionService } from '../src/modules/tesla/telemetry/telemetry-ingestion.service';
import { InMemoryTelemetryStream, pubSubMessageToStreamFields, TelemetryStreamWorker } from '../src/modules/tesla/telemetry/telemetry-stream';
import type { ParsedSample, SessionSnapshot, TelemetryRow } from '../src/modules/tesla/telemetry/telemetry.types';

const REF = 'vehicle-ref-alpha';

function sample(overrides: Partial<ParsedSample> = {}): ParsedSample {
  return {
    ts: '2026-01-01T00:00:00.000Z',
    gear: 'P',
    chargeState: 'Disconnected',
    batteryLevel: 80,
    usableBatteryLevel: 78,
    estRangeKm: 400,
    idealRangeKm: 420,
    odometerKm: 100,
    speedKph: 0,
    chargerPowerKw: 0,
    chargeEnergyAddedKwh: null,
    insideTempC: 21,
    outsideTempC: 5,
    sentryMode: false,
    locked: true,
    serviceMode: false,
    lat: 37.5,
    lng: 127.0,
    dcCharging: false,
    rawExtra: {},
    ...overrides,
  };
}

function at(iso: string, overrides: Partial<ParsedSample> = {}): ParsedSample {
  return sample({ ts: iso, ...overrides });
}

describe('Fleet telemetry ingestion', () => {
  it('maps typed protobuf JSON into kilometer columns and drops the vehicle ref from extras', () => {
    const parsed = parseFleetTelemetryPayload(
      JSON.stringify({
        vin: REF,
        createdAt: '2026-01-01T00:00:00.000Z',
        isResend: false,
        data: [
          { key: 'BatteryLevel', value: { intValue: 80 } },
          { key: 'Soc', value: { intValue: 78 } },
          { key: 'Odometer', value: { floatValue: 10 } },
          { key: 'VehicleSpeed', value: { floatValue: 10 } },
          { key: 'EstBatteryRange', value: { floatValue: 100 } },
          { key: 'Gear', value: { shiftStateValue: 'ShiftStateD' } },
          { key: 'ChargeState', value: { stringValue: 'Disconnected' } },
          { key: 'Location', value: { locationValue: { latitude: 37.5665, longitude: 126.978 } } },
          { key: 'Locked', value: { booleanValue: true } },
          { key: 'SentryMode', value: { sentryModeStateValue: 'SentryModeStateOff' } },
          { key: 'InsideTemp', value: { floatValue: 21.2 } },
          { key: 'PedalPosition', value: { floatValue: 12 } },
          { key: 'ACChargingPower', value: { floatValue: 7.2 } },
        ],
      }),
      { distanceUnit: 'miles' },
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.vehicleRef).toBe(REF);
    expect(parsed.sample.batteryLevel).toBe(80);
    expect(parsed.sample.usableBatteryLevel).toBe(78);
    expect(parsed.sample.odometerKm).toBe(Number((10 * MILES_TO_KM).toFixed(2)));
    expect(parsed.sample.speedKph).toBe(Number((10 * MILES_TO_KM).toFixed(1)));
    expect(parsed.sample.estRangeKm).toBe(Number((100 * MILES_TO_KM).toFixed(2)));
    expect(parsed.sample.gear).toBe('D');
    expect(parsed.sample.lat).toBe(37.5665);
    expect(parsed.sample.lng).toBe(126.978);
    expect(parsed.sample.locked).toBe(true);
    expect(parsed.sample.sentryMode).toBe(false);
    expect(parsed.sample.chargerPowerKw).toBe(7.2);
    expect(JSON.stringify(parsed.sample.rawExtra).includes(REF)).toBe(false);
    expect(parsed.sample.rawExtra.pedal).toBeUndefined();
    expect(parseTeslaLocationString('(37.5000 N, 127.0000 E)')).toEqual({ lat: 37.5, lng: 127 });
  });

  it('rejects binary payloads and keeps kilometer values when configured', () => {
    expect(parseFleetTelemetryPayload('\x00protobuf', { distanceUnit: 'miles' }).ok).toBe(false);
    const parsed = parseFleetTelemetryPayload(
      JSON.stringify({ vin: REF, createdAt: '2026-01-01T00:00:00.000Z', Odometer: 10, Gear: 'P' }),
      { distanceUnit: 'km' },
    );
    expect(parsed.ok && parsed.sample.odometerKm).toBe(10);
  });

  it('opens a drive on D, waits two minutes in P, and can resume', () => {
    let state: SessionSnapshot = { currentState: 'ASLEEP' };
    const ids = { driveId: 'drive-1', chargeId: 'charge-1' };
    let reduced = reduceSession(state, at('2026-01-01T00:00:00.000Z', { gear: 'D', speedKph: 30 }), ids);
    state = reduced.next;
    expect(reduced.effects.map((effect) => effect.type)).toContain('start_drive');
    expect(state.currentState).toBe('DRIVING');

    reduced = reduceSession(state, at('2026-01-01T00:10:00.000Z', { gear: 'P', odometerKm: 110 }), ids);
    state = reduced.next;
    expect(reduced.effects.some((effect) => effect.type === 'complete_drive')).toBe(false);
    expect(state.drive?.id).toBe('drive-1');

    reduced = reduceSession(state, at('2026-01-01T00:11:59.999Z', { gear: 'P', odometerKm: 110 }), ids);
    expect(reduced.next.drive?.id).toBe('drive-1');

    reduced = reduceSession(reduced.next, at('2026-01-01T00:12:00.000Z', { gear: 'P', odometerKm: 112, outsideTempC: 4 }), ids);
    const completed = reduced.effects.find((effect) => effect.type === 'complete_drive');
    expect(completed && completed.type === 'complete_drive' && completed.distanceKm).toBe(12);
    expect(reduced.next.drive).toBeUndefined();
    expect(reduced.next.currentState).toBe('ONLINE_IDLE');
  });

  it('cancels the park hold when the gear leaves P and ends a charge on the latest energy', () => {
    let state: SessionSnapshot = { currentState: 'ASLEEP' };
    const ids = { driveId: 'drive-1', chargeId: 'charge-1' };
    state = reduceSession(state, at('2026-01-01T00:00:00.000Z', { gear: 'D' }), ids).next;
    state = reduceSession(state, at('2026-01-01T00:05:00.000Z', { gear: 'P' }), ids).next;
    state = reduceSession(state, at('2026-01-01T00:06:00.000Z', { gear: 'R' }), ids).next;
    expect(state.drive?.pendingParkSince).toBeNull();
    expect(state.drive?.id).toBe('drive-1');

    state = { currentState: 'ONLINE_IDLE' };
    state = reduceSession(
      state,
      at('2026-01-01T01:00:00.000Z', { gear: 'P', chargeState: 'Charging', chargeEnergyAddedKwh: 1.5, chargerPowerKw: 7 }),
      ids,
    ).next;
    state = reduceSession(
      state,
      at('2026-01-01T02:00:00.000Z', { gear: 'P', chargeState: 'Charging', chargeEnergyAddedKwh: 3, chargerPowerKw: 6.5 }),
      ids,
    ).next;
    const done = reduceSession(
      state,
      at('2026-01-01T03:00:00.000Z', { gear: 'P', chargeState: 'Disconnected', chargeEnergyAddedKwh: 3, batteryLevel: 90 }),
      ids,
    );
    const effect = done.effects.find((item) => item.type === 'complete_charge');
    expect(effect && effect.type === 'complete_charge' && effect.energyAddedKwh).toBe(3);
    expect(done.next.charge).toBeUndefined();
  });

  it('marks service mode without dropping an open drive', () => {
    const reduced = reduceSession(
      { currentState: 'ASLEEP' },
      at('2026-01-01T00:00:00.000Z', { gear: 'D', serviceMode: true }),
      { driveId: 'drive-1', chargeId: 'charge-1' },
    );
    expect(reduced.next.currentState).toBe('SERVICE_MODE');
    expect(reduced.next.drive?.id).toBe('drive-1');
  });

  it('consumes a stream into Timescale rows and the vehicle cache without a Tesla call', async () => {
    const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'miles' });
    const repository = new InMemoryTelemetryRepository();
    repository.seed(REF, 'vehicle-1');
    const cache = new InMemoryVehicleStateCache();
    const ingestion = new TelemetryIngestionService(config, repository, cache);
    const stream = new InMemoryTelemetryStream();
    const worker = new TelemetryStreamWorker(stream, async (payload) => {
      const result = await ingestion.ingestPayload(payload);
      return result.status === 'stored' ? 'stored' : result.status === 'unmapped' ? 'unmapped' : 'invalid';
    });

    await stream.add(
      JSON.stringify({
        vin: REF,
        createdAt: '2026-01-01T00:00:00.000Z',
        data: [
          { key: 'Gear', value: { shiftStateValue: 'ShiftStateD' } },
          { key: 'BatteryLevel', value: { intValue: 80 } },
          { key: 'Odometer', value: { doubleValue: 10 } },
        ],
      }),
    );
    await stream.add('not-json');
    await stream.add(JSON.stringify({ vin: 'vehicle-ref-unknown', createdAt: '2026-01-01T00:00:01.000Z', Gear: 'P' }));

    const stats = await worker.pollOnce();
    expect(stats).toMatchObject({ read: 3, stored: 1, invalid: 1, unmapped: 1, failed: 0 });
    expect(stream.acked).toHaveLength(3);
    expect(repository.samples).toHaveLength(1);
    expect(repository.samples[0].vehicleId).toBe('vehicle-1');
    expect(repository.samples[0].gear).toBe('D');
    expect(repository.drives[0].status).toBe('IN_PROGRESS');
    expect(repository.vehicles.get('vehicle-1')?.currentState).toBe('DRIVING');
    const cached = cache.entries.get(`vehicle:state:${REF}`);
    expect(cached).toBeTruthy();
    expect(cached?.includes(REF)).toBe(false);

    const again = await worker.pollOnce();
    expect(again.read).toBe(0);
  });

  it('leaves a failed database write pending for another poll', async () => {
    const stream = new InMemoryTelemetryStream();
    await stream.add('{"vin":"vehicle-ref-alpha"}');
    let failed = false;
    const worker = new TelemetryStreamWorker(stream, async () => {
      if (!failed) {
        failed = true;
        throw new Error('db_down');
      }
      return 'stored';
    });
    expect((await worker.pollOnce()).failed).toBe(1);
    expect(stream.acked).toHaveLength(0);
    expect((await worker.pollOnce()).stored).toBe(1);
    expect(stream.acked).toHaveLength(1);
  });

  it('bridges vehicle-data pub/sub onto the stream and ignores other topics', () => {
    const bridged = pubSubMessageToStreamFields(`voltflow_V_{${REF}}`, '{"ok":true}', 'voltflow');
    expect(bridged).toEqual({ payload: '{"ok":true}' });
    expect(Object.keys(bridged ?? {})).toEqual(['payload']);
    expect(pubSubMessageToStreamFields(`voltflow_alerts_{${REF}}`, '{"ok":true}', 'voltflow')).toBeNull();
  });

  it('builds parameterized Timescale SQL and a postgres transaction without embedding a vehicle ref', async () => {
    const row: TelemetryRow = {
      vehicleId: 'vehicle-1',
      ts: '2026-01-01T00:00:00.000Z',
      batteryLevel: 80,
      usableBatteryLevel: 78,
      estRangeKm: 160.93,
      idealRangeKm: null,
      odometerKm: 16.09,
      speedKph: 16.1,
      gear: 'D',
      chargeState: 'Disconnected',
      chargerPowerKw: null,
      chargeEnergyAddedKwh: null,
      insideTempC: 21,
      outsideTempC: 5,
      sentryMode: false,
      locked: true,
      serviceMode: false,
      lat: 37.5,
      lng: 127,
      rawExtra: { rated_range_km: 170 },
    };
    const sql = buildTelemetryInsert([row, { ...row, ts: '2026-01-01T00:00:01.000Z' }]);
    expect(sql.text).toContain('INSERT INTO telemetry_samples');
    expect(sql.text).toContain('ST_MakePoint($19::float8, $18::float8)');
    expect(sql.text).toContain('ST_MakePoint($39::float8, $38::float8)');
    expect(sql.values).toContain('vehicle-1');
    expect(JSON.stringify(sql.values).includes(REF)).toBe(false);
    expect(FIND_VEHICLE_BY_REF_SQL).toBe('SELECT id FROM vehicles WHERE vin = $1');

    const calls: string[] = [];
    const client = {
      query: async (text: string) => {
        calls.push(text);
        return { rows: [] };
      },
      release() {},
    };
    const repository = new PostgresTelemetryRepository({
      query: async () => ({ rows: [] }),
      connect: async () => client,
    } as never);
    await repository.persist({
      vehicleId: 'vehicle-1',
      row,
      next: { currentState: 'DRIVING' },
      effects: [{ type: 'update_vehicle_state', state: 'DRIVING', seenAt: row.ts }],
    });
    expect(calls[0]).toBe('BEGIN');
    expect(calls.some((text) => text.includes('INSERT INTO telemetry_samples'))).toBe(true);
    expect(calls.some((text) => text.includes('UPDATE vehicles'))).toBe(true);
    expect(calls.at(-1)).toBe('COMMIT');
  });
});
