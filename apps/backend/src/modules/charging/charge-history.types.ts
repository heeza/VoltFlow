import type { ChargeType } from './charge-cost.service';

/** One finished charge session with its settlement and what it was matched to. */
export interface ChargeHistoryItem {
  chargeId: string;
  vehicleId: string;
  startedAt: string;
  /** Null only for a session that is still running (the manual-correction path). */
  endedAt: string | null;
  chargeType: ChargeType;
  energyAddedKwh: number | null;
  energyBilledKwh: number | null;
  unitPriceKrw: number | null;
  totalCostKrw: number | null;
  gasSavingsKrw: number | null;
  lat: number | null;
  lng: number | null;
  providerId: string | null;
  providerCode: string | null;
  providerNameKo: string | null;
  locationId: string | null;
  locationName: string | null;
  locationType: string | null;
  /** `cost_breakdown.needsReview`: the price was a fallback and should be checked. */
  needsReview: boolean;
  isManualOverride: boolean;
}

/** Keyset page request: newest first, `(ended_at, id) < cursor`. */
export interface ChargeListQuery {
  vehicleId: string;
  fromIso: string | null;
  toIso: string | null;
  limit: number;
  cursor: ChargeCursor | null;
}

export interface ChargeCursor {
  endedAt: string;
  chargeId: string;
}

/** The parts of an owned charge the manual-tariff correction needs. */
export interface OwnedCharge {
  chargeId: string;
  chargeType: ChargeType;
  startedAt: string;
  energyAddedKwh: number | null;
  lat: number | null;
  lng: number | null;
  costBreakdown: Record<string, unknown> | null;
}

export interface ManualTariffSettlement {
  energyBilledKwh: number;
  unitPriceKrw: number;
  totalCostKrw: number;
  gasSavingsKrw: number;
  matchedProviderId: string | null;
  costBreakdown: Record<string, unknown>;
}

export interface ChargeSplit {
  sessions: number;
  energyKwh: number;
  costKrw: number;
}

export interface ProviderChargeSplit extends ChargeSplit {
  providerId: string | null;
  providerCode: string | null;
  providerNameKo: string | null;
}

/** Headline numbers for the SNS share image the app renders. */
export interface ChargeShareCard {
  month: string;
  sessions: number;
  totalEnergyKwh: number;
  totalCostKrw: number;
  gasSavingsKrw: number;
  averageUnitPriceKrw: number | null;
  topProviderNameKo: string | null;
  headline: string;
}

export interface MonthlyChargeSummary {
  month: string;
  historyLimitedToDays?: number;
  /** Requested KST month bounds in UTC, with the lower bound clamped for limited plans. */
  from: string;
  to: string;
  sessions: number;
  /** Sessions with no settlement yet; they count in `sessions` but add no cost. */
  unsettledSessions: number;
  totalEnergyKwh: number;
  totalBilledKwh: number;
  totalCostKrw: number;
  gasSavingsKrw: number;
  averageUnitPriceKrw: number | null;
  acDc: { ac: ChargeSplit; dc: ChargeSplit };
  providers: ProviderChargeSplit[];
  shareCard: ChargeShareCard;
}

export interface ProviderTariff {
  chargerType: string;
  membershipType: string;
  season: string;
  touBand: string;
  startHour: number;
  endHour: number;
  pricePerKwh: number;
  effectiveFrom: string;
}

export interface KrChargingProvider {
  id: string;
  code: string;
  nameKo: string;
  logoUrl: string | null;
  tariffs: ProviderTariff[];
}
