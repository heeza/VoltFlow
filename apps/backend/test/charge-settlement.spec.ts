import { describe, expect, it } from 'vitest';
import { ChargeCostService } from '../src/modules/charging/charge-cost.service';
import { InMemoryChargeSettlementStore } from '../src/modules/charging/charge-settlement.repository';
import { ChargeSettlementService } from '../src/modules/charging/charge-settlement.service';
import type { ChargeSettlementCandidate } from '../src/modules/charging/charge-settlement.types';
import {
  buildHourlySlices,
  kstHour,
  scaleSlices,
  seasonForKstDate,
} from '../src/modules/charging/tariff-resolver';

function candidate(overrides: Partial<ChargeSettlementCandidate> = {}): ChargeSettlementCandidate {
  return {
    chargeId: 'charge-1',
    vehicleId: 'vehicle-1',
    startedAt: '2026-01-01T12:59:00.000Z',
    endedAt: '2026-01-01T14:45:00.000Z',
    chargeType: 'AC_SLOW',
    energyAddedKwh: 13.5,
    lat: 37.5,
    lng: 127,
    ...overrides,
  };
}

/** Cumulative readings: 4.5 kWh in KST hour 22, then 9 kWh in hour 23. */
const OVERNIGHT_SAMPLES = [
  { ts: '2026-01-01T12:59:00.000Z', chargeEnergyAddedKwh: 0 },
  { ts: '2026-01-01T13:10:00.000Z', chargeEnergyAddedKwh: 2 },
  { ts: '2026-01-01T13:40:00.000Z', chargeEnergyAddedKwh: 4.5 },
  { ts: '2026-01-01T14:10:00.000Z', chargeEnergyAddedKwh: 9 },
  { ts: '2026-01-01T14:40:00.000Z', chargeEnergyAddedKwh: 13.5 },
];

function service(store: InMemoryChargeSettlementStore) {
  return new ChargeSettlementService(new ChargeCostService(), store, { currentGasolinePriceKrw: async () => 1680 });
}

describe('Hourly slice rebuild', () => {
  it('turns cumulative readings into per-KST-hour energy', () => {
    const result = buildHourlySlices(OVERNIGHT_SAMPLES);
    expect(result.slices).toEqual([
      { hourKst: 22, energyAddedKwh: 4.5 },
      { hourKst: 23, energyAddedKwh: 9 },
    ]);
    expect(result.energyFromSamples).toBe(13.5);
    expect(result.resetDetected).toBe(false);
  });

  it('never produces negative energy when the counter resets', () => {
    const result = buildHourlySlices([
      { ts: '2026-01-01T13:00:00.000Z', chargeEnergyAddedKwh: 0 },
      { ts: '2026-01-01T13:30:00.000Z', chargeEnergyAddedKwh: 5 },
      { ts: '2026-01-01T14:00:00.000Z', chargeEnergyAddedKwh: 1 },
      { ts: '2026-01-01T14:30:00.000Z', chargeEnergyAddedKwh: 3 },
    ]);
    expect(result.resetDetected).toBe(true);
    expect(result.slices).toEqual([
      { hourKst: 22, energyAddedKwh: 5 },
      { hourKst: 23, energyAddedKwh: 2 },
    ]);
  });

  it('scales slices to the energy the car reported and reads KST hours and seasons', () => {
    expect(scaleSlices([{ hourKst: 22, energyAddedKwh: 4.5 }, { hourKst: 23, energyAddedKwh: 9 }], 27)).toEqual([
      { hourKst: 22, energyAddedKwh: 9 },
      { hourKst: 23, energyAddedKwh: 18 },
    ]);
    expect(kstHour('2026-01-01T13:00:00.000Z')).toBe(22);
    expect(seasonForKstDate('2026-07-15T00:00:00.000Z')).toBe('SUMMER');
    expect(seasonForKstDate('2026-01-01T12:59:00.000Z')).toBe('WINTER');
    expect(seasonForKstDate('2026-09-15T00:00:00.000Z')).toBe('SPRING_AUTUMN');
  });
});

describe('Charge settlement', () => {
  it('bills a saved location at its custom flat price', async () => {
    const store = new InMemoryChargeSettlementStore();
    store.samples.set('vehicle-1', OVERNIGHT_SAMPLES);
    store.locations.push({ id: 'loc-1', name: '집', vehicleId: 'vehicle-1', providerId: null, customPriceKrw: 310, useTouTariff: false });

    const outcome = await service(store).settleCharge(candidate());

    expect(outcome.status).toBe('settled');
    expect(outcome.tariff.source).toBe('USER_LOCATION');
    expect(outcome.tariff.needsReview).toBe(false);
    expect(outcome.energyAddedKwh).toBe(13.5);
    expect(outcome.energyBilledKwh).toBe(15);
    expect(outcome.totalCostKrw).toBe(4650);
    expect(outcome.gasSavingsKrw).toBe(6690);
    expect(store.saved[0].settlement.matchedLocationId).toBe('loc-1');
    expect(store.saved[0].settlement.costBreakdown.source).toBe('USER_LOCATION');
  });

  it('splits a station session across TOU bands', async () => {
    const store = new InMemoryChargeSettlementStore();
    store.samples.set('vehicle-1', OVERNIGHT_SAMPLES);
    store.stations.push({ id: 'station-1', name: '파워큐브 강남', providerId: 'provider-1', chargerType: 'AC_SLOW' });
    store.providers.set('provider-1', { id: 'provider-1', code: 'POWERCUBE', nameKo: '파워큐브' });
    store.tariffs.push(
      { providerId: 'provider-1', chargerType: 'AC_SLOW', season: 'ALL', membershipType: 'MEMBER', touBand: 'OFF_PEAK', startHour: 23, endHour: 9, pricePerKwh: 189 },
      { providerId: 'provider-1', chargerType: 'AC_SLOW', season: 'ALL', membershipType: 'MEMBER', touBand: 'MID_PEAK', startHour: 9, endHour: 11, pricePerKwh: 265 },
      { providerId: 'provider-1', chargerType: 'AC_SLOW', season: 'ALL', membershipType: 'MEMBER', touBand: 'ON_PEAK', startHour: 11, endHour: 23, pricePerKwh: 310 },
    );

    const outcome = await service(store).settleCharge(candidate());

    expect(outcome.tariff.source).toBe('KR_STATION');
    expect(outcome.tariff.providerCode).toBe('POWERCUBE');
    expect(outcome.tariff.needsReview).toBe(false);
    // 4.5 kWh at 22시 (ON_PEAK 310) + 9 kWh at 23시 (OFF_PEAK 189), AC loss 90%.
    expect(outcome.totalCostKrw).toBe(1550 + 1890);
    expect(outcome.slices).toEqual([
      { hourKst: 22, energyAddedKwh: 4.5 },
      { hourKst: 23, energyAddedKwh: 9 },
    ]);
  });

  it('flags a session that matched no location or station', async () => {
    const store = new InMemoryChargeSettlementStore();
    store.samples.set('vehicle-1', OVERNIGHT_SAMPLES);

    const outcome = await service(store).settleCharge(candidate());

    expect(outcome.tariff.source).toBe('DEFAULT');
    expect(outcome.tariff.needsReview).toBe(true);
    expect(outcome.totalCostKrw).toBe(15 * 240);
  });

  it('falls back to a single slice when no energy samples exist', async () => {
    const store = new InMemoryChargeSettlementStore();

    const outcome = await service(store).settleCharge(candidate());

    expect(outcome.flags).toContain('no_hourly_samples');
    expect(outcome.slices).toEqual([{ hourKst: 21, energyAddedKwh: 13.5 }]);
    expect(outcome.totalCostKrw).toBe(15 * 240);
  });

  it('scales the hourly split when telemetry missed part of the session', async () => {
    const store = new InMemoryChargeSettlementStore();
    store.samples.set('vehicle-1', OVERNIGHT_SAMPLES);

    const outcome = await service(store).settleCharge(candidate({ energyAddedKwh: 27 }));

    expect(outcome.flags).toContain('energy_scaled_to_session_total');
    expect(outcome.energyAddedKwh).toBe(27);
    expect(outcome.energyBilledKwh).toBe(30);
  });

  it('counts settled, skipped and review-needed sessions in a sweep', async () => {
    const store = new InMemoryChargeSettlementStore();
    store.charges.push(candidate(), candidate({ chargeId: 'charge-2' }));
    store.samples.set('vehicle-1', OVERNIGHT_SAMPLES);
    const settlement = service(store);
    store.saveSettlement = async (chargeId, value) => {
      if (chargeId === 'charge-2') return false;
      store.saved.push({ chargeId, settlement: value });
      return true;
    };

    const summary = await settlement.settlePending();

    expect(summary).toEqual({ settled: 1, skipped: 1, needsReview: 1, failed: 0 });
  });
});
