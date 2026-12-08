import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { toDriveItem, toDriveSummary, type DriveRow } from '../src/modules/drives/drives-mapper';
import {
  decodeCursor,
  encodeCursor,
  parseDateRange,
  parseDriveId,
  parseLimit,
  parseVehicleId,
} from '../src/modules/drives/drives-query';
import { InMemoryDrivesStore } from '../src/modules/drives/drives.repository';
import { DrivesService } from '../src/modules/drives/drives.service';
import { encodePolyline } from '../src/modules/drives/polyline';

const VEHICLE_ID = '11111111-1111-4111-8111-111111111111';
const DRIVE_ID = '22222222-2222-4222-8222-222222222222';

function row(overrides: Partial<DriveRow> = {}): DriveRow {
  return {
    id: DRIVE_ID,
    startedAt: '2026-01-01T00:00:00.000Z',
    endedAt: '2026-01-01T01:00:00.000Z',
    distanceKm: 50,
    startSoc: 80,
    endSoc: 60,
    avgOutsideTempC: 12.5,
    startLat: 37.5,
    startLng: 127,
    endLat: 37.6,
    endLng: 127.1,
    batteryCapacityKwh: 75,
    ...overrides,
  };
}

function errorOf(run: () => unknown): { error: string; status: number } {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpException) {
      return { error: (error.getResponse() as { error: string }).error, status: error.getStatus() };
    }
    throw error;
  }
  throw new Error('expected a failure');
}

describe('Drive query validation', () => {
  it('defaults the limit and rejects out-of-range values', () => {
    expect(parseLimit(undefined)).toBe(20);
    expect(parseLimit('100')).toBe(100);
    expect(errorOf(() => parseLimit('0'))).toEqual({ error: 'invalid_limit', status: 400 });
    expect(errorOf(() => parseLimit('101'))).toEqual({ error: 'invalid_limit', status: 400 });
    expect(errorOf(() => parseLimit('1.5'))).toEqual({ error: 'invalid_limit', status: 400 });
    expect(errorOf(() => parseLimit('abc'))).toEqual({ error: 'invalid_limit', status: 400 });
  });

  it('accepts an absent range and a range of at most 366 days', () => {
    expect(parseDateRange(undefined, undefined)).toEqual({ from: null, to: null });
    expect(parseDateRange('2026-01-01', '2026-12-31').from).toBe('2026-01-01T00:00:00.000Z');
    expect(errorOf(() => parseDateRange('2025-01-01', '2026-12-31'))).toEqual({
      error: 'date_range_too_large',
      status: 400,
    });
  });

  it('rejects unparseable dates and an inverted range', () => {
    expect(errorOf(() => parseDateRange('not-a-date', undefined))).toEqual({ error: 'invalid_from', status: 400 });
    expect(errorOf(() => parseDateRange(undefined, 'not-a-date'))).toEqual({ error: 'invalid_to', status: 400 });
    expect(errorOf(() => parseDateRange('2026-02-01', '2026-01-01'))).toEqual({
      error: 'invalid_date_range',
      status: 400,
    });
  });

  it('round-trips the keyset cursor and rejects anything else', () => {
    const cursor = encodeCursor('2026-01-01T00:00:00.000Z', DRIVE_ID);
    expect(decodeCursor(cursor)).toEqual({ startedAt: '2026-01-01T00:00:00.000Z', id: DRIVE_ID });
    expect(decodeCursor(undefined)).toBeNull();
    expect(errorOf(() => decodeCursor('bm90LWEtY3Vyc29y'))).toEqual({ error: 'invalid_cursor', status: 400 });
    expect(errorOf(() => decodeCursor(encodeCursor('nope', DRIVE_ID)))).toEqual({ error: 'invalid_cursor', status: 400 });
  });

  it('never lets a non-UUID reach SQL', () => {
    expect(parseVehicleId(VEHICLE_ID)).toBe(VEHICLE_ID);
    expect(errorOf(() => parseVehicleId('1; DROP TABLE drives'))).toEqual({
      error: 'vehicle_not_found',
      status: 404,
    });
    expect(errorOf(() => parseDriveId('abc'))).toEqual({ error: 'invalid_drive_id', status: 400 });
  });
});

describe('Drive item mapping', () => {
  it('derives energy from SOC and nominal capacity, and efficiency from distance', () => {
    expect(toDriveItem(row())).toMatchObject({
      durationMin: 60,
      socUsed: 20,
      energyUsedKwh: 15,
      efficiencyWhPerKm: 300,
    });
  });

  it('has no energy without a known pack size and no efficiency under 0.5 km', () => {
    expect(toDriveItem(row({ batteryCapacityKwh: null }))).toMatchObject({
      energyUsedKwh: null,
      efficiencyWhPerKm: null,
    });
    expect(toDriveItem(row({ distanceKm: 0.4 })).efficiencyWhPerKm).toBeNull();
    expect(toDriveItem(row({ startSoc: null })).socUsed).toBeNull();
  });

  it('weights the summary efficiency by distance', () => {
    const summary = toDriveSummary({
      driveCount: 2,
      totalDistanceKm: 100,
      totalEnergyKwh: 20,
      efficiencyDistanceKm: 100,
      efficiencyEnergyKwh: 20,
    });
    expect(summary).toEqual({ driveCount: 2, totalDistanceKm: 100, totalEnergyKwh: 20, avgEfficiencyWhPerKm: 200 });
    expect(
      toDriveSummary({
        driveCount: 0,
        totalDistanceKm: 0,
        totalEnergyKwh: 0,
        efficiencyDistanceKm: 0,
        efficiencyEnergyKwh: 0,
      }).avgEfficiencyWhPerKm,
    ).toBeNull();
  });
});

describe('Polyline encoding', () => {
  it('matches the reference example from the Google polyline algorithm', () => {
    expect(
      encodePolyline([
        [38.5, -120.2],
        [40.7, -120.95],
        [43.252, -126.453],
      ]),
    ).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });

  it('encodes an empty path as an empty string', () => {
    expect(encodePolyline([])).toBe('');
  });
});

describe('DrivesService', () => {
  function seeded(): { store: InMemoryDrivesStore; service: DrivesService } {
    const store = new InMemoryDrivesStore();
    store.rows.push(
      row({ id: '33333333-3333-4333-8333-333333333333', startedAt: '2026-01-03T00:00:00.000Z' }),
      row({ id: DRIVE_ID, startedAt: '2026-01-02T00:00:00.000Z' }),
      row({ id: '44444444-4444-4444-8444-444444444444', startedAt: '2026-01-01T00:00:00.000Z' }),
    );
    return { store, service: new DrivesService(store, entitlementsFor('PRO')) };
  }

  it('pages newest first with a cursor that does not repeat or skip a row', async () => {
    const { service } = seeded();
    const first = await service.list(TEST_USER_ID, VEHICLE_ID, { from: null, to: null }, 2, null);
    expect(first.items.map((item) => item.startedAt)).toEqual([
      '2026-01-03T00:00:00.000Z',
      '2026-01-02T00:00:00.000Z',
    ]);

    const second = await service.list(TEST_USER_ID, VEHICLE_ID, { from: null, to: null }, 2, decodeCursor(first.nextCursor!));
    expect(second.items.map((item) => item.id)).toEqual(['44444444-4444-4444-8444-444444444444']);
    expect(second.nextCursor).toBeNull();
  });

  it('filters by range and summarises the same rows', async () => {
    const { service } = seeded();
    const range = parseDateRange('2026-01-02', '2026-01-03');
    const page = await service.list(TEST_USER_ID, VEHICLE_ID, range, 20, null);
    expect(page.items).toHaveLength(2);

    const summary = await service.summarize(TEST_USER_ID, VEHICLE_ID, range);
    expect(summary).toEqual({ driveCount: 2, totalDistanceKm: 100, totalEnergyKwh: 30, avgEfficiencyWhPerKm: 300 });
  });

  it('clamps Free lists and summaries and gates older paths at the same boundary', async () => {
    const { store, service: pro } = seeded();
    const free = new DrivesService(store, entitlementsFor('FREE'));
    const range = parseDateRange('2026-01-01', undefined);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-01-10T00:00:00.000Z'));
      const page = await free.list(TEST_USER_ID, VEHICLE_ID, range, 20, null);
      expect(page).toMatchObject({ historyLimitedToDays: 7, nextCursor: null });
      expect(page.items.map((item) => item.startedAt)).toEqual(['2026-01-03T00:00:00.000Z']);
      await expect(free.summarize(TEST_USER_ID, VEHICLE_ID, { from: null, to: null }))
        .resolves.toMatchObject({ driveCount: 1, historyLimitedToDays: 7 });
      await expect(free.list(TEST_USER_ID, VEHICLE_ID, parseDateRange(undefined, '2026-01-02'), 20, null))
        .resolves.toEqual({ items: [], nextCursor: null, historyLimitedToDays: 7 });
      await expect(free.path(TEST_USER_ID, VEHICLE_ID, DRIVE_ID)).rejects.toMatchObject({
        status: 402, response: { error: 'plan_limit', feature: 'driveHistoryDays', limit: 7 },
      });
      await expect(free.path(TEST_USER_ID, VEHICLE_ID, page.items[0].id)).resolves.toHaveProperty('points');
      await expect(pro.path(TEST_USER_ID, VEHICLE_ID, DRIVE_ID)).resolves.toHaveProperty('points');
      const paidPage = await pro.list(TEST_USER_ID, VEHICLE_ID, range, 20, null);
      expect(paidPage.items).toHaveLength(3);
      expect(paidPage).not.toHaveProperty('historyLimitedToDays');
    } finally {
      vi.useRealTimers();
    }
  });

  it('answers 404 for a drive that is not under this vehicle', async () => {
    const { service } = seeded();
    await expect(service.path(TEST_USER_ID, VEHICLE_ID, '55555555-5555-4555-8555-555555555555')).rejects.toMatchObject({
      response: { error: 'drive_not_found' },
      status: 404,
    });
  });

  it('returns points with their timestamps and an encoded polyline', async () => {
    const { store, service } = seeded();
    store.paths.set(DRIVE_ID, [
      { ts: '2026-01-02T00:00:00.000Z', lat: 38.5, lng: -120.2 },
      { ts: '2026-01-02T00:10:00.000Z', lat: 40.7, lng: -120.95 },
    ]);
    const path = await service.path(TEST_USER_ID, VEHICLE_ID, DRIVE_ID);
    expect(path.points).toEqual([
      [38.5, -120.2, '2026-01-02T00:00:00.000Z'],
      [40.7, -120.95, '2026-01-02T00:10:00.000Z'],
    ]);
    expect(path.polyline).toBe('_p~iF~ps|U_ulLnnqC');
  });
});
