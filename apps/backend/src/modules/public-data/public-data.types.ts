export type SyncJob = 'STATION_SYNC' | 'FUEL_PRICE_SYNC';
export type SyncStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED';
export type ChargerType = 'AC_SLOW' | 'DC_FAST';

/** A station folded from its charger rows, before its provider row is resolved. */
export interface StationDraft {
  /** `statId` */
  externalStatId: string;
  name: string;
  address: string | null;
  /** `busiId`, the operator code every charger of the station shares. */
  busiId: string;
  /** Operator names seen on the chargers (`busiNm`, then `bnm`). */
  operatorNames: string[];
  chargerType: ChargerType;
  lat: number;
  lng: number;
}

/** How a sync attempt ended. A failure carries the redacted reason instead of throwing. */
export type SyncRunSummary =
  | { status: 'SUCCEEDED'; counts: Record<string, number> }
  | { status: 'FAILED'; error: string };

/** A `kr_charging_providers` row the sync needs to exist before it can point a station at it. */
export interface ProviderRow {
  code: string;
  nameKo: string;
}

/** A station with its provider resolved, ready for `kr_charging_stations`. */
export interface StationWrite {
  providerId: string;
  externalStatId: string;
  name: string;
  address: string | null;
  chargerType: ChargerType;
  lat: number;
  lng: number;
}

export interface SyncRunView {
  job: SyncJob;
  status: SyncStatus;
  startedAt: string;
  finishedAt: string | null;
  /** Per-job counters, e.g. `{ fetched: 41230, upserted: 41100, skipped: 12, failedBatches: 0 }`. */
  counts: Record<string, number>;
  /** Redacted message; null unless the run failed. */
  error: string | null;
}

export interface PublicDataStatus {
  lastRuns: Record<SyncJob, SyncRunView | null>;
  stationCount: number;
  /** Latest `fuel_prices.trade_date` (YYYY-MM-DD), or null before the first sync. */
  latestFuelPriceDate: string | null;
}

export interface FuelPriceRecord {
  productCode: string;
  productName: string | null;
  /** YYYY-MM-DD */
  tradeDate: string;
  priceKrwPerLiter: number;
}
