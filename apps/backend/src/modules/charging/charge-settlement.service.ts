import { FuelPriceService } from '../public-data/fuel-price.service';
import { errorCode } from '../common/log-error';
import { Inject, Injectable } from '@nestjs/common';
import { ChargeCostService } from './charge-cost.service';
import { CHARGE_SETTLEMENT_STORE } from './charging.tokens';
import type { ChargeSettlementStore } from './charge-settlement.repository';
import type {
  ChargeSettlementCandidate,
  ChargeSettlementOutcome,
  ResolvedTariff,
} from './charge-settlement.types';
import {
  buildHourlySlices,
  FALLBACK_PRICE_KRW,
  flatBand,
  kstDate,
  kstHour,
  pickLatestBands,
  scaleSlices,
  seasonForKstDate,
} from './tariff-resolver';

/** Public charger matching radius from docs/04 §2.1. */
export const STATION_MATCH_RADIUS_METERS = 50;

export interface SettlementSummary {
  settled: number;
  skipped: number;
  needsReview: number;
  failed: number;
}

/**
 * Korean charge settlement from docs/04 §2.1: match the location to a tariff,
 * split the session energy across TOU hours, correct for charging loss and
 * persist the result on the charge row.
 */
@Injectable()
export class ChargeSettlementService {
  constructor(
    private readonly chargeCost: ChargeCostService,
    @Inject(CHARGE_SETTLEMENT_STORE) private readonly store: ChargeSettlementStore,
    @Inject(FuelPriceService) private readonly fuelPrice: Pick<FuelPriceService, 'currentGasolinePriceKrw'>,
  ) {}

  async settlePending(limit = 20): Promise<SettlementSummary> {
    const candidates = await this.store.findUnsettledCharges(limit);
    const summary: SettlementSummary = { settled: 0, skipped: 0, needsReview: 0, failed: 0 };
    for (const candidate of candidates) {
      try {
        const outcome = await this.settleCharge(candidate);
        if (outcome.status !== 'settled') {
          summary.skipped += 1;
          continue;
        }
        summary.settled += 1;
        if (outcome.tariff.needsReview) summary.needsReview += 1;
      } catch (error) {
        summary.failed += 1;
        console.error('charge_settlement_failed', { chargeId: candidate.chargeId, error: errorCode(error) });
      }
    }
    return summary;
  }

  async settleCharge(candidate: ChargeSettlementCandidate): Promise<ChargeSettlementOutcome> {
    const flags: string[] = [];
    const samples = await this.store.loadEnergySamples(candidate.vehicleId, candidate.startedAt, candidate.endedAt);
    const { slices, energyFromSamples, resetDetected } = buildHourlySlices(samples);
    if (resetDetected) flags.push('energy_counter_reset');

    const sessionEnergy = candidate.energyAddedKwh ?? energyFromSamples;
    let hourly = scaleSlices(slices, sessionEnergy);
    if (hourly.length === 0) {
      // Nothing to split by hour; bill the whole session in its start hour.
      flags.push('no_hourly_samples');
      hourly = [{ hourKst: kstHour(candidate.startedAt) ?? 0, energyAddedKwh: sessionEnergy }];
    } else if (energyFromSamples > 0 && Math.abs(sessionEnergy - energyFromSamples) > 0.05) {
      flags.push('energy_scaled_to_session_total');
    }

    const tariff = await this.resolveTariff(candidate);
    const cost = this.chargeCost.calculateChargeCost({
      chargeType: candidate.chargeType,
      slices: hourly,
      tariffs: tariff.bands,
      // Opinet's latest national average; the fuel-savings figure tracks the real pump price.
      gasolinePriceKrwPerL: await this.fuelPrice.currentGasolinePriceKrw(),
    });

    const saved = await this.store.saveSettlement(candidate.chargeId, {
      energyBilledKwh: cost.energyBilledKwh,
      unitPriceKrw: cost.averageUnitPriceKrw,
      totalCostKrw: cost.totalCostKrw,
      gasSavingsKrw: cost.gasSavingsKrw,
      matchedLocationId: tariff.locationId,
      matchedProviderId: tariff.providerId,
      costBreakdown: {
        source: tariff.source,
        providerCode: tariff.providerCode,
        needsReview: tariff.needsReview,
        flags,
        slices: hourly,
        bands: cost.breakdown,
        efficiencyFactor: cost.efficiencyFactor,
        energyFromSamples,
      },
    });

    return {
      chargeId: candidate.chargeId,
      status: saved ? 'settled' : 'skipped',
      tariff,
      energyAddedKwh: cost.energyAddedKwh,
      energyBilledKwh: cost.energyBilledKwh,
      totalCostKrw: cost.totalCostKrw,
      gasSavingsKrw: cost.gasSavingsKrw,
      slices: hourly,
      flags,
    };
  }

  /** Saved location, then the public station database, then a flagged fallback. */
  private async resolveTariff(candidate: ChargeSettlementCandidate): Promise<ResolvedTariff> {
    const { lat, lng } = candidate;
    if (lat != null && lng != null) {
      const location = await this.store.findUserLocation(candidate.vehicleId, lat, lng);
      if (location) {
        if (location.customPriceKrw != null) {
          return {
            source: 'USER_LOCATION',
            providerId: location.providerId,
            providerCode: null,
            locationId: location.id,
            stationId: null,
            bands: flatBand(location.customPriceKrw),
            needsReview: false,
          };
        }
        if (location.providerId) {
          const provider = await this.store.loadProvider(location.providerId);
          const bands = await this.loadBands(location.providerId, candidate);
          if (bands.length > 0) {
            return {
              source: 'USER_LOCATION',
              providerId: location.providerId,
              providerCode: provider?.code ?? null,
              locationId: location.id,
              stationId: null,
              bands,
              // A location that opted out of TOU without a custom price has no flat rate to use.
              needsReview: !location.useTouTariff,
            };
          }
        }
        return this.fallback(candidate, location.id, location.providerId);
      }

      const station = await this.store.findNearestStation(lat, lng, STATION_MATCH_RADIUS_METERS);
      if (station) {
        const provider = await this.store.loadProvider(station.providerId);
        const bands = await this.loadBands(station.providerId, candidate);
        if (bands.length > 0) {
          return {
            source: 'KR_STATION',
            providerId: station.providerId,
            providerCode: provider?.code ?? null,
            locationId: null,
            stationId: station.id,
            bands,
            needsReview: false,
          };
        }
        return this.fallback(candidate, null, station.providerId);
      }
    }

    return this.fallback(candidate, null, null);
  }

  private async loadBands(providerId: string, candidate: ChargeSettlementCandidate) {
    const rows = await this.store.loadTariffBands({
      providerId,
      chargerType: candidate.chargeType,
      season: seasonForKstDate(candidate.startedAt),
      membershipType: 'MEMBER',
      onDate: kstDate(candidate.startedAt),
    });
    return pickLatestBands(rows);
  }

  private fallback(
    candidate: ChargeSettlementCandidate,
    locationId: string | null,
    providerId: string | null,
  ): ResolvedTariff {
    const supercharger = candidate.chargeType === 'SUPERCHARGER';
    const price = supercharger
      ? FALLBACK_PRICE_KRW.SUPERCHARGER
      : candidate.chargeType === 'DC_FAST'
        ? FALLBACK_PRICE_KRW.DC_FAST
        : FALLBACK_PRICE_KRW.AC_SLOW;
    return {
      source: supercharger ? 'SUPERCHARGER' : 'DEFAULT',
      providerId,
      providerCode: null,
      locationId,
      stationId: null,
      bands: flatBand(price),
      needsReview: true,
    };
  }
}
