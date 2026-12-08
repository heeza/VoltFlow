import { HttpException, Inject, Injectable } from '@nestjs/common';
import { isUuid } from '../common/values';
import { LocationsService } from '../locations/locations.service';
import type { SavedLocation } from '../locations/locations.validation';
import { ChargeCostService, type HourlyChargeSlice, type TariffBand } from './charge-cost.service';
import { parseTariffOverrideBody, type TariffOverrideInput } from './charge-api.validation';
import { CHARGE_HISTORY_STORE, CHARGE_SETTLEMENT_STORE } from './charging.tokens';
import type { ChargeHistoryStore } from './charge-history.repository';
import type { ChargeHistoryItem, ManualTariffSettlement, OwnedCharge } from './charge-history.types';
import type { ChargeSettlementStore } from './charge-settlement.repository';
import { flatBand, kstDate, kstHour, pickLatestBands, seasonForKstDate } from './tariff-resolver';

export interface TariffOverrideResult {
  charge: ChargeHistoryItem;
  savedLocation: SavedLocation | null;
}

/**
 * Manual tariff correction (PATCH /charges/:chargeId/tariff). Re-bills one charge
 * with a price the owner typed or with a provider's tariff, then marks the row
 * `is_cost_manual_override` so the settlement worker leaves it alone.
 */
@Injectable()
export class ChargeTariffService {
  constructor(
    private readonly chargeCost: ChargeCostService,
    @Inject(CHARGE_SETTLEMENT_STORE) private readonly tariffs: ChargeSettlementStore,
    @Inject(CHARGE_HISTORY_STORE) private readonly store: ChargeHistoryStore,
    private readonly locations: LocationsService,
  ) {}

  async applyOverride(userId: string, chargeId: string, body: unknown): Promise<TariffOverrideResult> {
    const input = parseTariffOverrideBody(body);
    if (!isUuid(userId) || !isUuid(chargeId)) throw notFound();
    const charge = await this.store.findOwnedCharge(userId, chargeId);
    if (!charge) throw notFound();
    if (charge.energyAddedKwh == null || charge.energyAddedKwh <= 0) {
      throw new HttpException({ error: 'charge_energy_unknown' }, 422);
    }
    if (input.preset && (charge.lat == null || charge.lng == null)) {
      throw new HttpException({ error: 'charge_location_unknown' }, 422);
    }

    const bands = input.unitPriceKrw != null ? flatBand(input.unitPriceKrw) : await this.providerBands(input.providerId!, charge);
    const slices = this.slicesFor(charge);
    const cost = this.chargeCost.calculateChargeCost({ chargeType: charge.chargeType, slices, tariffs: bands });
    const settlement: ManualTariffSettlement = {
      energyBilledKwh: cost.energyBilledKwh,
      unitPriceKrw: cost.averageUnitPriceKrw,
      totalCostKrw: cost.totalCostKrw,
      gasSavingsKrw: cost.gasSavingsKrw,
      matchedProviderId: input.providerId,
      costBreakdown: {
        source: 'MANUAL',
        needsReview: false,
        flags: ['manual_tariff_override'],
        slices,
        bands: cost.breakdown,
        efficiencyFactor: cost.efficiencyFactor,
        previousBreakdown: charge.costBreakdown,
      },
    };

    const updated = await this.store.saveManualTariff(userId, chargeId, settlement);
    if (!updated) throw notFound();
    // shortcut: the preset is written after the charge is re-billed, so a preset conflict
    // (409) leaves the corrected charge without a preset; wrap both in one transaction if that matters.
    const savedLocation = input.preset ? await this.savePreset(userId, charge, input) : null;
    return { charge: updated, savedLocation };
  }

  /** Reuse the hourly split of the automatic settlement so a provider price keeps its TOU bands. */
  private slicesFor(charge: OwnedCharge): HourlyChargeSlice[] {
    const previous = charge.costBreakdown?.slices;
    const usable = Array.isArray(previous)
      ? previous
          .map((slice) => slice as { hourKst?: unknown; energyAddedKwh?: unknown })
          .filter(
            (slice) =>
              typeof slice.hourKst === 'number' &&
              slice.hourKst >= 0 &&
              slice.hourKst <= 23 &&
              typeof slice.energyAddedKwh === 'number' &&
              slice.energyAddedKwh > 0,
          )
          .map((slice) => ({ hourKst: slice.hourKst as number, energyAddedKwh: slice.energyAddedKwh as number }))
      : [];
    if (usable.length > 0) return usable;
    return [{ hourKst: kstHour(charge.startedAt) ?? 0, energyAddedKwh: charge.energyAddedKwh ?? 0 }];
  }

  private async providerBands(providerId: string, charge: OwnedCharge): Promise<TariffBand[]> {
    const provider = await this.tariffs.loadProvider(providerId);
    if (!provider) throw new HttpException({ error: 'provider_not_found' }, 422);
    const bands = pickLatestBands(
      await this.tariffs.loadTariffBands({
        providerId,
        chargerType: charge.chargeType,
        season: seasonForKstDate(charge.startedAt),
        membershipType: 'MEMBER',
        onDate: kstDate(charge.startedAt),
      }),
    );
    if (bands.length === 0) throw new HttpException({ error: 'provider_tariff_not_found' }, 422);
    return bands;
  }

  private async savePreset(
    userId: string,
    charge: OwnedCharge,
    input: TariffOverrideInput,
  ): Promise<SavedLocation> {
    return this.locations.create(userId, {
      name: input.preset!.name,
      locationType: input.preset!.locationType,
      lat: charge.lat,
      lng: charge.lng,
      radiusMeters: input.preset!.radiusMeters,
      providerId: input.providerId,
      customPriceKrw: input.unitPriceKrw,
      // A typed price is flat; a provider preset keeps following that provider's TOU bands.
      useTouTariff: input.unitPriceKrw == null,
    });
  }
}

function notFound(): HttpException {
  return new HttpException({ error: 'charge_not_found' }, 404);
}
