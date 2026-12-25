import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import { HttpException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HEALTH_DAYS, MAX_HEALTH_DAYS, parseDays } from '../src/modules/battery-health/battery-health.controller';
import { InMemoryBatteryHealthStore } from '../src/modules/battery-health/battery-health.repository';
import { BatteryHealthService, kstDate } from '../src/modules/battery-health/battery-health.service';
import {
  cohortSizeBucket,
  estimateSoh,
  median,
  rangeBasedFullRangeKm,
  resolveNominalCapacityKwh,
  usableCapacityFromCharge,
  type ChargeEstimateInput,
} from '../src/modules/battery-health/soh-estimator';

const VEHICLE_ID = '11111111-1111-4111-8111-111111111111';
const NOW = '2026-03-10T03:00:00.000Z';

function charge(overrides: Partial<ChargeEstimateInput> = {}): ChargeEstimateInput {
  return { startSoc: 20, endSoc: 80, energyAddedKwh: 45, avgOutsideTempC: 15, ...overrides };
}

function seedVehicle(store: InMemoryBatteryHealthStore, overrides: Partial<{ vehicleId: string; odometerKm: number | null; batteryCapacityKwh: number | null }> = {}): void {
  store.vehicles.push({
    vehicleId: VEHICLE_ID,
    modelCode: '3',
    trimBadging: 'LR',
    modelYear: 2024,
    batteryCapacityKwh: 75,
    odometerKm: 30_000,
    ...overrides,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Capacity estimate from a charge', () => {
  it('divides the added energy by the SOC swing', () => {
    expect(usableCapacityFromCharge(charge())).toBeCloseTo(75, 5);
  });

  it('needs a swing of at least 20% and a positive energy figure', () => {
    expect(usableCapacityFromCharge(charge({ startSoc: 61, endSoc: 80 }))).toBeNull();
    expect(usableCapacityFromCharge(charge({ energyAddedKwh: 0 }))).toBeNull();
    expect(usableCapacityFromCharge(charge({ energyAddedKwh: null }))).toBeNull();
    expect(usableCapacityFromCharge(charge({ startSoc: null }))).toBeNull();
  });

  it('drops sessions below 10 degrees but keeps sessions with no temperature reading', () => {
    expect(usableCapacityFromCharge(charge({ avgOutsideTempC: 9.9 }))).toBeNull();
    expect(usableCapacityFromCharge(charge({ avgOutsideTempC: 10 }))).not.toBeNull();
    expect(usableCapacityFromCharge(charge({ avgOutsideTempC: null }))).not.toBeNull();
  });
});

describe('SOH estimate', () => {
  it('takes the median and compares it with the nominal pack size', () => {
    const estimate = estimateSoh(
      [charge(), charge({ energyAddedKwh: 44 }), charge({ energyAddedKwh: 46 })],
      75,
    );
    expect(estimate).toEqual({ usableCapacityKwh: 75, sohPercent: 100, nominalCapacityKwh: 75, sampleCount: 3 });
  });

  it('reports degradation below 100%', () => {
    const estimate = estimateSoh([charge({ energyAddedKwh: 36 })], 75);
    expect(estimate).toMatchObject({ usableCapacityKwh: 60, sohPercent: 80 });
  });

  it('has no estimate without usable charges or without a nominal capacity', () => {
    expect(estimateSoh([], 75)).toBeNull();
    expect(estimateSoh([charge({ avgOutsideTempC: -5 })], 75)).toBeNull();
    expect(estimateSoh([charge()], null)).toBeNull();
  });

  it('computes a median for both odd and even counts', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('Nominal capacity', () => {
  it('prefers the vehicle value and falls back to the approximate model table', () => {
    expect(resolveNominalCapacityKwh(82.5, '3', 'P')).toBe(82.5);
    expect(resolveNominalCapacityKwh(null, '3', 'lr')).toBe(78);
    expect(resolveNominalCapacityKwh(null, 'Y', null)).toBeNull();
    expect(resolveNominalCapacityKwh(null, 'Y L', null)).toBe(88.2);
    expect(resolveNominalCapacityKwh(null, 'S', 'P')).toBeNull();
  });
});

describe('Range-based indicator and cohort buckets', () => {
  it('scales the ideal range to a full pack and ignores low SOC readings', () => {
    expect(
      rangeBasedFullRangeKm([
        { batteryLevel: 50, idealRangeKm: 200 },
        { batteryLevel: 80, idealRangeKm: 330 },
        { batteryLevel: 10, idealRangeKm: 40 },
        { batteryLevel: null, idealRangeKm: 300 },
      ]),
    ).toBe(406.25);
    expect(rangeBasedFullRangeKm([])).toBeNull();
  });

  it('buckets the cohort size so small cohorts are not identifiable', () => {
    expect(cohortSizeBucket(null)).toBeNull();
    expect(cohortSizeBucket(4)).toBe('<5');
    expect(cohortSizeBucket(5)).toBe('5-9');
    expect(cohortSizeBucket(49)).toBe('10-49');
    expect(cohortSizeBucket(50)).toBe('50+');
  });
});

describe('Battery health request validation', () => {
  it('defaults to 180 days and caps at 730', () => {
    expect(parseDays(undefined)).toBe(DEFAULT_HEALTH_DAYS);
    expect(parseDays('730')).toBe(MAX_HEALTH_DAYS);
    for (const raw of ['0', '731', '1.5', 'abc']) {
      try {
        parseDays(raw);
        throw new Error('expected a failure');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getResponse()).toEqual({ error: 'invalid_days' });
      }
    }
  });

  it('dates the run in KST', () => {
    expect(kstDate('2026-03-09T15:30:00.000Z')).toBe('2026-03-10');
  });
});

describe('BatteryHealthService', () => {
  it('writes one snapshot per vehicle per day and re-running the day is idempotent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = new InMemoryBatteryHealthStore();
    seedVehicle(store);
    store.charges.set(VEHICLE_ID, [charge({ energyAddedKwh: 45 })]);
    store.rangeSamples.set(VEHICLE_ID, [{ batteryLevel: 50, idealRangeKm: 200 }]);
    const service = new BatteryHealthService(store, entitlementsFor('PRO'));

    const first = await service.runDaily(NOW);
    expect(first).toMatchObject({ recordedDate: '2026-03-10', written: 1, skipped: 0, failed: 0 });
    await service.runDaily(NOW);
    expect(store.snapshots.get(VEHICLE_ID)).toHaveLength(1);
    expect(store.snapshotInputs[0]).toMatchObject({
      recordedDate: '2026-03-10',
      odometerKm: 30_000,
      estimatedCapacityKwh: 75,
      sohPercent: 100,
      rangeBasedFullRangeKm: 400,
    });
    expect(store.percentileUpdates).toEqual(['2026-03-10', '2026-03-10']);
  });

  it('skips vehicles with no odometer or no usable charge, and survives one failing vehicle', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = new InMemoryBatteryHealthStore();
    seedVehicle(store);
    seedVehicle(store, { vehicleId: '22222222-2222-4222-8222-222222222222', odometerKm: null });
    seedVehicle(store, { vehicleId: '33333333-3333-4333-8333-333333333333' });
    store.charges.set(VEHICLE_ID, [charge()]);
    store.charges.set('33333333-3333-4333-8333-333333333333', []);
    const upsert = store.upsertSnapshot.bind(store);
    store.upsertSnapshot = async (snapshot) => {
      if (snapshot.vehicleId === VEHICLE_ID) throw new Error('write failed');
      return upsert(snapshot);
    };

    const summary = await new BatteryHealthService(store, entitlementsFor('PRO')).runDaily(NOW);
    expect(summary).toMatchObject({ written: 0, skipped: 2, failed: 1 });
    expect(errors).toHaveBeenCalledWith('battery_health_snapshot_failed', {
      vehicleId: VEHICLE_ID,
      error: 'Error', // the message is not logged: driver messages can carry row values
    });
  });

  it('answers the latest snapshot and the daily series inside the window', async () => {
    const store = new InMemoryBatteryHealthStore();
    store.snapshots.set(VEHICLE_ID, [
      {
        recordedDate: '2026-01-01',
        odometerKm: 29_000,
        estimatedCapacityKwh: 76,
        sohPercent: 101.33,
        peerPercentile: null,
        peerCohortSize: 3,
        rangeBasedFullRangeKm: 400,
      },
      {
        recordedDate: '2026-03-09',
        odometerKm: 30_000,
        estimatedCapacityKwh: 75,
        sohPercent: 100,
        peerPercentile: 62.5,
        peerCohortSize: 12,
        rangeBasedFullRangeKm: 405,
      },
    ]);
    const service = new BatteryHealthService(store, entitlementsFor('PRO'));

    const health = await service.getHealth(TEST_USER_ID, VEHICLE_ID, 180, NOW);
    expect(health.latest).toEqual({
      date: '2026-03-09',
      odometerKm: 30_000,
      estimatedCapacityKwh: 75,
      sohPercent: 100,
      peerPercentile: 62.5,
      cohortSizeBucket: '10-49',
      rangeBasedFullRangeKm: 405,
    });
    expect(health.series?.map((point) => point.date)).toEqual(['2026-01-01', '2026-03-09']);

    const narrow = await service.getHealth(TEST_USER_ID, VEHICLE_ID, 30, NOW);
    expect(narrow.series?.map((point) => point.date)).toEqual(['2026-03-09']);
    expect(health).not.toHaveProperty('upgradeRequired');

    const free = new BatteryHealthService(store, entitlementsFor('FREE'));
    await expect(free.getHealth(TEST_USER_ID, VEHICLE_ID, 1, '2026-03-30T00:00:00.000Z'))
      .resolves.toMatchObject({
        latest: { date: '2026-03-09', sohPercent: 100, peerPercentile: null, cohortSizeBucket: null },
        series: null,
        upgradeRequired: true,
      });
    expect((await service.getHealth(TEST_USER_ID, '44444444-4444-4444-8444-444444444444', 30, NOW)).latest).toBeNull();
  });
});
