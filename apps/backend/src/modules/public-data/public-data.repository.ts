import type { Pool } from 'pg';
import {
  COUNT_STATIONS_SQL,
  FINISH_SYNC_RUN_SQL,
  HAS_SUCCESSFUL_RUN_SQL,
  INSERT_SYNC_RUN_SQL,
  LAST_RUN_PER_JOB_SQL,
  LATEST_FUEL_PRICE_DATE_SQL,
  LATEST_FUEL_PRICE_SQL,
  LOAD_PROVIDER_IDS_SQL,
  UPSERT_FUEL_PRICES_SQL,
  UPSERT_PROVIDERS_SQL,
  UPSERT_STATIONS_SQL,
} from './public-data-sql';
import type {
  FuelPriceRecord,
  ProviderRow,
  PublicDataStatus,
  StationWrite,
  SyncJob,
  SyncRunView,
  SyncStatus,
} from './public-data.types';

export interface PublicDataStore {
  startRun(job: SyncJob): Promise<string>;
  finishRun(runId: string, status: SyncStatus, counts: Record<string, number>, error: string | null): Promise<void>;
  hasSucceededSince(job: SyncJob, sinceIso: string): Promise<boolean>;
  /** Makes sure every provider code exists and answers code → id. */
  ensureProviders(providers: ProviderRow[]): Promise<Map<string, string>>;
  /** Inserts or updates each station; answers how many rows were written. */
  upsertStations(rows: StationWrite[]): Promise<number>;
  upsertFuelPrices(prices: FuelPriceRecord[]): Promise<number>;
  latestFuelPrice(productCode: string): Promise<FuelPriceRecord | null>;
  status(): Promise<PublicDataStatus>;
}

type SyncRunRow = SyncRunView & { id: string };

/** Test double, and the store used when persistence is off. Seed it directly. */
export class InMemoryPublicDataStore implements PublicDataStore {
  readonly runs: SyncRunRow[] = [];
  /** provider code → id */
  readonly providers = new Map<string, string>();
  /** external_stat_id → row */
  readonly stations = new Map<string, StationWrite>();
  /** `${productCode}|${tradeDate}` → row */
  readonly fuelPrices = new Map<string, FuelPriceRecord>();
  /** Overridable in tests, like the clock on the auth guard. */
  clock: () => number = () => Date.now();
  private sequence = 0;

  async startRun(job: SyncJob): Promise<string> {
    const id = `run-${++this.sequence}`;
    this.runs.push({ id, job, status: 'RUNNING', startedAt: new Date(this.clock()).toISOString(), finishedAt: null, counts: {}, error: null });
    return id;
  }

  async finishRun(runId: string, status: SyncStatus, counts: Record<string, number>, error: string | null): Promise<void> {
    const row = this.runs.find((run) => run.id === runId);
    if (row) Object.assign(row, { status, counts, error, finishedAt: new Date(this.clock()).toISOString() });
  }

  async hasSucceededSince(job: SyncJob, sinceIso: string): Promise<boolean> {
    const since = Date.parse(sinceIso);
    return this.runs.some((run) => run.job === job && run.status === 'SUCCEEDED' && Date.parse(run.startedAt) >= since);
  }

  async ensureProviders(providers: ProviderRow[]): Promise<Map<string, string>> {
    for (const { code } of providers) {
      if (!this.providers.has(code)) this.providers.set(code, `provider-${code}`);
    }
    return new Map(providers.map(({ code }): [string, string] => [code, this.providers.get(code)!]));
  }

  async upsertStations(rows: StationWrite[]): Promise<number> {
    for (const row of rows) this.stations.set(row.externalStatId, row);
    return rows.length;
  }

  async upsertFuelPrices(prices: FuelPriceRecord[]): Promise<number> {
    for (const price of prices) this.fuelPrices.set(`${price.productCode}|${price.tradeDate}`, price);
    return prices.length;
  }

  async latestFuelPrice(productCode: string): Promise<FuelPriceRecord | null> {
    return (
      [...this.fuelPrices.values()]
        .filter((price) => price.productCode === productCode)
        .sort((a, b) => b.tradeDate.localeCompare(a.tradeDate))
        .at(0) ?? null
    );
  }

  async status(): Promise<PublicDataStatus> {
    const last = (job: SyncJob) => this.runs.filter((run) => run.job === job).at(-1) ?? null;
    return {
      lastRuns: { STATION_SYNC: last('STATION_SYNC'), FUEL_PRICE_SYNC: last('FUEL_PRICE_SYNC') },
      stationCount: this.stations.size,
      latestFuelPriceDate: [...this.fuelPrices.values()].map((price) => price.tradeDate).sort().at(-1) ?? null,
    };
  }
}

export class PostgresPublicDataStore implements PublicDataStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async startRun(job: SyncJob): Promise<string> {
    const result = await this.pool.query(INSERT_SYNC_RUN_SQL, [job]);
    return String(result.rows[0].id);
  }

  async finishRun(runId: string, status: SyncStatus, counts: Record<string, number>, error: string | null): Promise<void> {
    await this.pool.query(FINISH_SYNC_RUN_SQL, [runId, status, JSON.stringify(counts), error]);
  }

  async hasSucceededSince(job: SyncJob, sinceIso: string): Promise<boolean> {
    const result = await this.pool.query(HAS_SUCCESSFUL_RUN_SQL, [job, sinceIso]);
    return result.rows.length > 0;
  }

  async ensureProviders(providers: ProviderRow[]): Promise<Map<string, string>> {
    if (providers.length === 0) return new Map();
    const codes = providers.map((provider) => provider.code);
    await this.pool.query(UPSERT_PROVIDERS_SQL, [codes, providers.map((provider) => provider.nameKo)]);
    const result = await this.pool.query(LOAD_PROVIDER_IDS_SQL, [codes]);
    return new Map(result.rows.map((row): [string, string] => [String(row.code), String(row.id)]));
  }

  async upsertStations(rows: StationWrite[]): Promise<number> {
    if (rows.length === 0) return 0;
    const columns = [
      rows.map((row) => row.providerId),
      rows.map((row) => row.externalStatId),
      rows.map((row) => row.name),
      rows.map((row) => row.address),
      rows.map((row) => row.chargerType),
      rows.map((row) => row.lat),
      rows.map((row) => row.lng),
    ];
    const result = await this.pool.query(UPSERT_STATIONS_SQL, columns);
    return result.rowCount ?? 0;
  }

  async upsertFuelPrices(prices: FuelPriceRecord[]): Promise<number> {
    if (prices.length === 0) return 0;
    const result = await this.pool.query(UPSERT_FUEL_PRICES_SQL, [
      prices.map((price) => price.productCode),
      prices.map((price) => price.tradeDate),
      prices.map((price) => price.priceKrwPerLiter),
    ]);
    return result.rowCount ?? 0;
  }

  async latestFuelPrice(productCode: string): Promise<FuelPriceRecord | null> {
    const row = (await this.pool.query(LATEST_FUEL_PRICE_SQL, [productCode])).rows[0];
    if (!row) return null;
    return { productCode, productName: null, tradeDate: String(row.trade_date), priceKrwPerLiter: Number(row.price_krw_per_liter) };
  }

  async status(): Promise<PublicDataStatus> {
    const [runs, stations, fuel] = await Promise.all([
      this.pool.query(LAST_RUN_PER_JOB_SQL),
      this.pool.query(COUNT_STATIONS_SQL),
      this.pool.query(LATEST_FUEL_PRICE_DATE_SQL),
    ]);
    const lastRuns: Record<SyncJob, SyncRunView | null> = { STATION_SYNC: null, FUEL_PRICE_SYNC: null };
    for (const row of runs.rows) {
      const job = row.job as SyncJob;
      if (job !== 'STATION_SYNC' && job !== 'FUEL_PRICE_SYNC') continue;
      lastRuns[job] = {
        job,
        status: row.status,
        startedAt: new Date(row.started_at).toISOString(),
        finishedAt: row.finished_at == null ? null : new Date(row.finished_at).toISOString(),
        counts: row.counts ?? {},
        error: row.error ?? null,
      };
    }
    return {
      lastRuns,
      stationCount: Number(stations.rows[0].n),
      latestFuelPriceDate: fuel.rows[0].trade_date == null ? null : String(fuel.rows[0].trade_date),
    };
  }
}
