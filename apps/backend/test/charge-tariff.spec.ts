import { describe, expect, it } from 'vitest';
import { ChargeCostService } from '../src/modules/charging/charge-cost.service';
import { InMemoryChargeHistoryStore } from '../src/modules/charging/charge-history.repository';
import type { ChargeHistoryItem } from '../src/modules/charging/charge-history.types';
import { ChargeTariffService } from '../src/modules/charging/charge-tariff.service';
import { InMemoryChargeSettlementStore } from '../src/modules/charging/charge-settlement.repository';
import { InMemorySavedLocationStore } from '../src/modules/locations/locations.repository';
import { LocationsService } from '../src/modules/locations/locations.service';

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CHARGE_ID = '11111111-1111-4111-8111-111111111111';
const PROVIDER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const VEHICLE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

/** 13.5 kWh AC: 4.5 kWh at KST 22시 and 9 kWh at 23시, as the automatic settlement stored it. */
const BREAKDOWN = {
  source: 'DEFAULT',
  needsReview: true,
  slices: [
    { hourKst: 22, energyAddedKwh: 4.5 },
    { hourKst: 23, energyAddedKwh: 9 },
  ],
};

function charge(overrides: Partial<ChargeHistoryItem> = {}): ChargeHistoryItem {
  return {
    chargeId: CHARGE_ID,
    vehicleId: VEHICLE_ID,
    startedAt: '2026-03-10T13:00:00.000Z',
    endedAt: '2026-03-10T15:00:00.000Z',
    chargeType: 'AC_SLOW',
    energyAddedKwh: 13.5,
    energyBilledKwh: 15,
    unitPriceKrw: 240,
    totalCostKrw: 3600,
    gasSavingsKrw: 7740,
    lat: 37.5665,
    lng: 126.978,
    providerId: null,
    providerCode: null,
    providerNameKo: null,
    locationId: null,
    locationName: null,
    locationType: null,
    needsReview: true,
    isManualOverride: false,
    ...overrides,
  };
}

function setup(overrides: Partial<ChargeHistoryItem> = {}) {
  const history = new InMemoryChargeHistoryStore();
  const tariffs = new InMemoryChargeSettlementStore();
  const locations = new InMemorySavedLocationStore();
  history.charges.push(charge(overrides));
  history.owners.set(CHARGE_ID, USER_ID);
  history.breakdowns.set(CHARGE_ID, BREAKDOWN);
  return {
    history,
    tariffs,
    locations,
    service: new ChargeTariffService(new ChargeCostService(), tariffs, history, new LocationsService(locations)),
  };
}

async function rejection(promise: Promise<unknown>): Promise<{ status: number; error: string }> {
  try {
    await promise;
  } catch (error) {
    const response = (error as { getResponse?: () => unknown }).getResponse?.() as { error: string };
    return { status: (error as { getStatus: () => number }).getStatus(), error: response.error };
  }
  throw new Error('expected a rejection');
}

describe('Manual tariff correction', () => {
  it('re-bills the charge at the typed price and marks it overridden', async () => {
    const { history, service } = setup();

    const result = await service.applyOverride(USER_ID, CHARGE_ID, { unitPriceKrw: 300 });

    // 13.5 kWh / 0.90 AC efficiency = 15 billed kWh at 300 KRW.
    expect(result.charge).toMatchObject({
      energyBilledKwh: 15,
      unitPriceKrw: 300,
      totalCostKrw: 4500,
      gasSavingsKrw: 6840,
      isManualOverride: true,
      needsReview: false,
    });
    expect(result.savedLocation).toBeNull();
    const breakdown = history.breakdowns.get(CHARGE_ID);
    expect(breakdown).toMatchObject({ source: 'MANUAL', needsReview: false, previousBreakdown: BREAKDOWN });
    expect(breakdown?.flags).toEqual(['manual_tariff_override']);
  });

  it('re-bills with the provider TOU bands when a provider is given instead of a price', async () => {
    const { tariffs, service } = setup();
    tariffs.providers.set(PROVIDER_ID, { id: PROVIDER_ID, code: 'POWERCUBE', nameKo: '파워큐브' });
    tariffs.tariffs.push(
      { providerId: PROVIDER_ID, chargerType: 'AC_SLOW', season: 'ALL', membershipType: 'MEMBER', touBand: 'MID_PEAK', startHour: 22, endHour: 23, pricePerKwh: 265 },
      { providerId: PROVIDER_ID, chargerType: 'AC_SLOW', season: 'ALL', membershipType: 'MEMBER', touBand: 'OFF_PEAK', startHour: 23, endHour: 9, pricePerKwh: 189 },
    );

    const result = await service.applyOverride(USER_ID, CHARGE_ID, { providerId: PROVIDER_ID });

    // 5 kWh billed at 265 + 10 kWh billed at 189.
    expect(result.charge).toMatchObject({ totalCostKrw: 1325 + 1890, providerId: PROVIDER_ID, isManualOverride: true });
  });

  it('refuses a provider without a tariff and a provider that does not exist', async () => {
    const { tariffs, service } = setup();
    tariffs.providers.set(PROVIDER_ID, { id: PROVIDER_ID, code: 'POWERCUBE', nameKo: '파워큐브' });

    expect(await rejection(service.applyOverride(USER_ID, CHARGE_ID, { providerId: PROVIDER_ID }))).toEqual({
      status: 422,
      error: 'provider_tariff_not_found',
    });
    const unknown = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    expect(await rejection(service.applyOverride(USER_ID, CHARGE_ID, { providerId: unknown }))).toEqual({
      status: 422,
      error: 'provider_not_found',
    });
  });

  it('answers 404 for a charge of another user and for ids that are not UUIDs', async () => {
    const { service } = setup();

    expect(await rejection(service.applyOverride(OTHER_USER_ID, CHARGE_ID, { unitPriceKrw: 300 }))).toEqual({
      status: 404,
      error: 'charge_not_found',
    });
    expect(await rejection(service.applyOverride(USER_ID, 'charge-1', { unitPriceKrw: 300 }))).toEqual({
      status: 404,
      error: 'charge_not_found',
    });
    expect(await rejection(service.applyOverride('demo-user', CHARGE_ID, { unitPriceKrw: 300 }))).toEqual({
      status: 404,
      error: 'charge_not_found',
    });
  });

  it('demands exactly one of unitPriceKrw and providerId, within 1..2000', async () => {
    const { service } = setup();
    const run = (body: unknown) => rejection(service.applyOverride(USER_ID, CHARGE_ID, body));

    expect(await run({})).toEqual({ status: 400, error: 'invalid_tariff_override' });
    expect(await run({ unitPriceKrw: 300, providerId: PROVIDER_ID })).toEqual({ status: 400, error: 'invalid_tariff_override' });
    expect(await run({ unitPriceKrw: 0 })).toEqual({ status: 400, error: 'invalid_unit_price_krw' });
    expect(await run({ unitPriceKrw: 2001 })).toEqual({ status: 400, error: 'invalid_unit_price_krw' });
    expect(await run({ unitPriceKrw: '300' })).toEqual({ status: 400, error: 'invalid_unit_price_krw' });
    expect(await run({ providerId: 'powercube' })).toEqual({ status: 400, error: 'invalid_provider_id' });
    expect(await run({ unitPriceKrw: 300, savePresetForLocation: { name: '', locationType: 'HOME', radiusMeters: 150 } })).toEqual({
      status: 400,
      error: 'invalid_location_name',
    });
  });

  it('cannot re-bill a session whose energy is unknown', async () => {
    const { service } = setup({ energyAddedKwh: null });

    expect(await rejection(service.applyOverride(USER_ID, CHARGE_ID, { unitPriceKrw: 300 }))).toEqual({
      status: 422,
      error: 'charge_energy_unknown',
    });
  });

  it('saves a location preset at the charge with the typed price', async () => {
    const { locations, service } = setup();

    const result = await service.applyOverride(USER_ID, CHARGE_ID, {
      unitPriceKrw: 280,
      savePresetForLocation: { name: '집 (우리 아파트)', locationType: 'HOME', radiusMeters: 120 },
    });

    expect(result.savedLocation).toMatchObject({
      name: '집 (우리 아파트)',
      locationType: 'HOME',
      lat: 37.5665,
      lng: 126.978,
      radiusMeters: 120,
      customPriceKrw: 280,
      providerId: null,
      useTouTariff: false,
    });
    expect(await new LocationsService(locations).list(USER_ID)).toHaveLength(1);
  });

  it('keeps a provider preset on the provider TOU tariff', async () => {
    const { tariffs, locations, service } = setup();
    locations.providers.add(PROVIDER_ID);
    tariffs.providers.set(PROVIDER_ID, { id: PROVIDER_ID, code: 'POWERCUBE', nameKo: '파워큐브' });
    tariffs.tariffs.push({
      providerId: PROVIDER_ID,
      chargerType: 'AC_SLOW',
      season: 'ALL',
      membershipType: 'MEMBER',
      touBand: 'FLAT',
      startHour: 0,
      endHour: 24,
      pricePerKwh: 189,
    });

    const result = await service.applyOverride(USER_ID, CHARGE_ID, {
      providerId: PROVIDER_ID,
      savePresetForLocation: { name: '회사', locationType: 'WORK', radiusMeters: 200 },
    });

    expect(result.savedLocation).toMatchObject({ providerId: PROVIDER_ID, customPriceKrw: null, useTouTariff: true });
  });

  it('needs a charge location for the preset and still re-bills when the preset conflicts', async () => {
    const noLocation = setup({ lat: null, lng: null });
    expect(
      await rejection(
        noLocation.service.applyOverride(USER_ID, CHARGE_ID, {
          unitPriceKrw: 300,
          savePresetForLocation: { name: '집', locationType: 'HOME', radiusMeters: 150 },
        }),
      ),
    ).toEqual({ status: 422, error: 'charge_location_unknown' });

    const { history, locations, service } = setup();
    await new LocationsService(locations).create(USER_ID, { name: '집', locationType: 'HOME', lat: 37.5, lng: 127 });
    const preset = { name: '본가', locationType: 'HOME' as const, radiusMeters: 150 };
    expect(await rejection(service.applyOverride(USER_ID, CHARGE_ID, { unitPriceKrw: 300, savePresetForLocation: preset }))).toEqual({
      status: 409,
      error: 'home_location_exists',
    });
    // The charge itself was corrected before the preset was refused.
    expect(history.charges[0]).toMatchObject({ totalCostKrw: 4500, isManualOverride: true });
  });
});
