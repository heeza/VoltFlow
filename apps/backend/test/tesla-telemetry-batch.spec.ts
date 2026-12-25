import { describe, expect, it } from 'vitest';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { buildTelemetryInsert } from '../src/modules/tesla/telemetry/telemetry-sql';
import {
  InMemoryTelemetryRepository,
  PostgresTelemetryRepository,
} from '../src/modules/tesla/telemetry/telemetry.repository';
import {
  InMemoryVehicleStateCache,
  TelemetryIngestionService,
} from '../src/modules/tesla/telemetry/telemetry-ingestion.service';
import {
  InMemoryTelemetryStream,
  TelemetryStreamWorker,
  type StreamEntry,
} from '../src/modules/tesla/telemetry/telemetry-stream';
import { shouldSweepParkHolds } from '../src/modules/tesla/telemetry/redis-telemetry';
import type { TelemetryRow } from '../src/modules/tesla/telemetry/telemetry.types';
import { unmetered } from './tesla-usage.fixture';

const REF = 'vehicle-ref-alpha';

function vehicleEntry(ts: string, signals: Record<string, unknown>): StreamEntry {
  return { id: `${ts}`, payload: JSON.stringify({ vin: REF, createdAt: ts, ...signals }), recordType: 'V' };
}

function alertEntry(): StreamEntry {
  return {
    id: 'alert-1',
    payload: JSON.stringify({
      alerts: [{ name: 'BMS_a066', audiences: ['Customer'], startedAt: '2026-01-01T00:00:00Z', endedAt: null }],
      createdAt: '2026-01-01T00:00:05Z',
      vin: REF,
    }),
    recordType: 'alerts',
  };
}

function ingestionWith(repository: InMemoryTelemetryRepository): TelemetryIngestionService {
  const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
  repository.seed(REF, 'vehicle-1');
  return new TelemetryIngestionService(config, repository, new InMemoryVehicleStateCache(), unmetered);
}

class BatchFailingRepository extends InMemoryTelemetryRepository {
  batchCalls = 0;
  failingTs = '2026-01-01T00:00:02.000Z';

  async persistBatch(): Promise<Set<string>> {
    this.batchCalls += 1;
    throw new Error('batch_down');
  }

  async persist(input: Parameters<InMemoryTelemetryRepository['persist']>[0]): Promise<Set<string>> {
    if (input.row.ts === this.failingTs) throw new Error('row_down');
    return super.persist(input);
  }
}

describe('Telemetry batch ingestion', () => {
  it('writes a whole poll in one transaction with one sample insert and one vehicle state update', async () => {
    const calls: string[] = [];
    const client = {
      query: async (text: string) => {
        calls.push(text);
        return { rows: [] };
      },
      release() {},
    };
    const repository = new PostgresTelemetryRepository({
      query: async (text: string) => {
        calls.push(text);
        if (text.includes('vin = ANY')) return { rows: [{ id: 'vehicle-1', vin: REF }] };
        return { rows: [] };
      },
      connect: async () => client,
    } as never);
    const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
    const ingestion = new TelemetryIngestionService(config, repository, new InMemoryVehicleStateCache(), unmetered);

    const outcomes = await ingestion.ingestBatch([
      vehicleEntry('2026-01-01T00:00:00.000Z', { Gear: 'D', Odometer: 1000 }),
      vehicleEntry('2026-01-01T00:00:01.000Z', { Gear: 'D', Odometer: 1000.1 }),
      vehicleEntry('2026-01-01T00:00:02.000Z', { Gear: 'P', Odometer: 1000.2 }),
    ]);

    expect(outcomes).toEqual(['stored', 'stored', 'stored']);
    expect(calls.filter((text) => text === 'BEGIN')).toHaveLength(1);
    expect(calls.filter((text) => text === 'COMMIT')).toHaveLength(1);
    expect(calls.filter((text) => text.includes('INSERT INTO telemetry_samples'))).toHaveLength(1);
    expect(calls.filter((text) => text.includes('UPDATE vehicles'))).toHaveLength(1);
    expect(calls.filter((text) => text.includes('vin = ANY'))).toHaveLength(1);
  });

  it('keeps session effects in order when a drive starts and ends inside one poll', async () => {
    const repository = new InMemoryTelemetryRepository();
    const ingestion = ingestionWith(repository);

    const outcomes = await ingestion.ingestBatch([
      vehicleEntry('2026-01-01T00:00:00.000Z', { Gear: 'D', Odometer: 100 }),
      vehicleEntry('2026-01-01T00:10:00.000Z', { Gear: 'P', Odometer: 110 }),
      vehicleEntry('2026-01-01T00:12:00.000Z', { Gear: 'P', Odometer: 112 }),
    ]);

    expect(outcomes).toEqual(['stored', 'stored', 'stored']);
    expect(repository.samples).toHaveLength(3);
    expect(repository.drives).toHaveLength(1);
    expect(repository.drives[0].status).toBe('COMPLETED');
    expect(repository.drives[0].distanceKm).toBe(12);
  });

  it('falls back to per-record writes when the batch transaction fails', async () => {
    const repository = new BatchFailingRepository();
    const ingestion = ingestionWith(repository);

    const outcomes = await ingestion.ingestBatch([
      vehicleEntry('2026-01-01T00:00:00.000Z', { Gear: 'D', Odometer: 100 }),
      vehicleEntry('2026-01-01T00:00:01.000Z', { Gear: 'D', Odometer: 101 }),
      vehicleEntry('2026-01-01T00:00:02.000Z', { Gear: 'D', Odometer: 102 }),
    ]);

    expect(outcomes).toEqual(['stored', 'stored', 'failed']);
    expect(repository.batchCalls).toBe(1);
    expect(repository.samples).toHaveLength(2);
    expect(repository.drives).toHaveLength(1);
  });

  it('does not advance the cached session when a batch write rolls back', async () => {
    const calls: string[] = [];
    const client = {
      query: async (text: string) => {
        calls.push(text);
        if (text.includes('INSERT INTO telemetry_samples')) throw new Error('db_down');
        return { rows: [] };
      },
      release() {},
    };
    const repository = new PostgresTelemetryRepository({
      query: async () => ({ rows: [] }),
      connect: async () => client,
    } as never);
    const row: TelemetryRow = {
      vehicleId: 'vehicle-1',
      ts: '2026-01-01T00:00:00.000Z',
      batteryLevel: 80,
      usableBatteryLevel: 78,
      estRangeKm: null,
      idealRangeKm: null,
      odometerKm: 100,
      speedKph: 0,
      gear: 'D',
      chargeState: null,
      chargerPowerKw: null,
      chargeEnergyAddedKwh: null,
      insideTempC: null,
      outsideTempC: null,
      sentryMode: null,
      locked: null,
      serviceMode: null,
      lat: null,
      lng: null,
      rawExtra: {},
    };

    await expect(
      repository.persistBatch({
        writes: [{ vehicleId: 'vehicle-1', row, next: { currentState: 'DRIVING' }, effects: [] }],
        alerts: [],
      }),
    ).rejects.toThrow('db_down');

    expect(calls).toContain('ROLLBACK');
    expect(await repository.openSessions()).toEqual([]);
  });

  it('reports unmapped, invalid and alert records inside a batch', async () => {
    const repository = new InMemoryTelemetryRepository();
    const ingestion = ingestionWith(repository);

    const outcomes = await ingestion.ingestBatch([
      vehicleEntry('2026-01-01T00:00:00.000Z', { Gear: 'D', Odometer: 100 }),
      { id: 'unmapped', payload: JSON.stringify({ vin: 'vehicle-ref-unknown', createdAt: '2026-01-01T00:00:01.000Z', Gear: 'P' }) },
      { id: 'invalid', payload: 'not-json' },
      alertEntry(),
    ]);

    expect(outcomes).toEqual(['stored', 'unmapped', 'invalid', 'alerts']);
    expect(repository.samples).toHaveLength(1);
    expect(repository.alerts).toHaveLength(1);
  });

  it('leaves the vehicle cache on the last merged state of the poll', async () => {
    const repository = new InMemoryTelemetryRepository();
    const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
    repository.seed(REF, 'vehicle-1');
    const cache = new InMemoryVehicleStateCache();
    const ingestion = new TelemetryIngestionService(config, repository, cache, unmetered);

    await ingestion.ingestBatch([
      vehicleEntry('2026-01-01T00:00:00.000Z', { Gear: 'D', Odometer: 1000, BatteryLevel: 80 }),
      vehicleEntry('2026-01-01T00:00:30.000Z', { InsideTemp: 22 }),
    ]);

    const cached = JSON.parse(cache.entries.get(`vehicle:state:${REF}`) ?? '{}') as {
      batteryLevel: number;
      odometerKm: number;
      state: string;
      seenAt: string;
    };
    expect(cached.batteryLevel).toBe(80);
    expect(cached.odometerKm).toBe(1000);
    expect(cached.state).toBe('DRIVING');
    expect(cached.seenAt).toBe('2026-01-01T00:00:30.000Z');
  });

  it('builds a 200-row insert well inside the postgres parameter limit', () => {
    const base: TelemetryRow = {
      vehicleId: 'vehicle-1',
      ts: '2026-01-01T00:00:00.000Z',
      batteryLevel: 80,
      usableBatteryLevel: 78,
      estRangeKm: 400,
      idealRangeKm: 420,
      odometerKm: 100,
      speedKph: 0,
      gear: 'P',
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
      rawExtra: {},
    };
    const rows = Array.from({ length: 200 }, (_, index) => ({
      ...base,
      ts: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
    }));

    const statement = buildTelemetryInsert(rows);

    expect(statement.values).toHaveLength(4000);
    expect(statement.values.length).toBeLessThan(65_535);
    expect(statement.text.split('ST_MakePoint').length - 1).toBe(200);
  });

  it('acks only the entries before a failed batch outcome and skips the park-hold sweep', async () => {
    const stream = new InMemoryTelemetryStream();
    await stream.add('a');
    await stream.add('b');
    await stream.add('c');
    const worker = new TelemetryStreamWorker(stream, async () => 'stored', {
      ingestBatch: async () => ['stored', 'failed', 'stored'],
    });

    const stats = await worker.pollOnce(3);

    expect(stats).toMatchObject({ read: 3, stored: 1, failed: 1 });
    expect(stream.acked).toEqual(['1-0']);
    expect(shouldSweepParkHolds(stats, 3)).toBe(false);
  });

  it('acks a drained poll and acks nothing when the batch ingestor throws', async () => {
    const drained = new InMemoryTelemetryStream();
    await drained.add('a');
    await drained.add('b');
    const okWorker = new TelemetryStreamWorker(drained, async () => 'stored', {
      ingestBatch: async () => ['stored', 'stored'],
    });

    const stats = await okWorker.pollOnce(3);

    expect(stats).toMatchObject({ read: 2, stored: 2, failed: 0 });
    expect(drained.acked).toEqual(['1-0', '2-0']);
    expect(shouldSweepParkHolds(stats, 3)).toBe(true);

    const failing = new InMemoryTelemetryStream();
    await failing.add('a');
    await failing.add('b');
    const failingWorker = new TelemetryStreamWorker(failing, async () => 'stored', {
      ingestBatch: async () => {
        throw new Error('worker_down');
      },
    });

    const failedStats = await failingWorker.pollOnce(2);

    expect(failedStats).toMatchObject({ read: 2, failed: 2 });
    expect(failing.acked).toHaveLength(0);
  });
});
