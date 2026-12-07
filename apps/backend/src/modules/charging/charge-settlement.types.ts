import type { ChargeType, HourlyChargeSlice, TariffBand } from './charge-cost.service';

/** One telemetry row used to rebuild hourly charge energy. */
export interface EnergySample {
  ts: string;
  chargeEnergyAddedKwh: number | null;
}

/** A finished charge session that still has no Korean settlement. */
export interface ChargeSettlementCandidate {
  chargeId: string;
  vehicleId: string;
  startedAt: string;
  endedAt: string;
  chargeType: ChargeType;
  energyAddedKwh: number | null;
  lat: number | null;
  lng: number | null;
}

export interface UserLocationMatch {
  id: string;
  name: string;
  providerId: string | null;
  customPriceKrw: number | null;
  useTouTariff: boolean;
}

export interface StationMatch {
  id: string;
  name: string;
  providerId: string;
  chargerType: string;
}

export interface ProviderInfo {
  id: string;
  code: string;
  nameKo: string;
}

export type TariffSource = 'USER_LOCATION' | 'KR_STATION' | 'SUPERCHARGER' | 'DEFAULT';

export interface ResolvedTariff {
  source: TariffSource;
  providerId: string | null;
  providerCode: string | null;
  locationId: string | null;
  stationId: string | null;
  bands: TariffBand[];
  /** True when the price could not be matched to a real tariff and a fallback was used. */
  needsReview: boolean;
}

export interface PersistedSettlement {
  energyBilledKwh: number;
  unitPriceKrw: number;
  totalCostKrw: number;
  gasSavingsKrw: number;
  matchedLocationId: string | null;
  matchedProviderId: string | null;
  costBreakdown: Record<string, unknown>;
}

export interface ChargeSettlementOutcome {
  chargeId: string;
  status: 'settled' | 'skipped';
  tariff: ResolvedTariff;
  energyAddedKwh: number;
  energyBilledKwh: number;
  totalCostKrw: number;
  gasSavingsKrw: number;
  slices: HourlyChargeSlice[];
  flags: string[];
}
