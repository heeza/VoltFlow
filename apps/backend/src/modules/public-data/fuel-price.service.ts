import { Inject, Injectable } from '@nestjs/common';
import type { HttpTransport } from '../tesla/http/http-transport';
import { HTTP_TRANSPORT } from '../tesla/tesla.tokens';
import { fetchFuelPrices, GASOLINE_PRODUCT_CODE } from './opinet.client';
import type { PublicDataConfig } from './public-data.config';
import type { PublicDataStore } from './public-data.repository';
import { PUBLIC_DATA_CONFIG, PUBLIC_DATA_STORE } from './public-data.tokens';
import type { SyncJob, SyncRunSummary } from './public-data.types';
import { runDailyIfDue, runRecorded } from './sync-run';

export const FUEL_PRICE_JOB: SyncJob = 'FUEL_PRICE_SYNC';

/**
 * National average 휘발유 price used until the first Opinet sync lands, or when persistence is
 * off. It is the same 1,680원/L the charging module hardcodes, so switching to this service
 * changes nothing until real prices are stored.
 */
export const FALLBACK_GASOLINE_PRICE_KRW_PER_LITER = 1680;

@Injectable()
export class FuelPriceService {
  constructor(
    @Inject(PUBLIC_DATA_CONFIG) private readonly config: PublicDataConfig,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
    @Inject(PUBLIC_DATA_STORE) private readonly store: PublicDataStore,
  ) {}

  /** Docs/04 §2.1 step 4: the 오피넷 전국 평균 휘발유가 of the latest stored trading day. */
  async currentGasolinePriceKrw(): Promise<number> {
    return (await this.store.latestFuelPrice(GASOLINE_PRODUCT_CODE))?.priceKrwPerLiter ?? FALLBACK_GASOLINE_PRICE_KRW_PER_LITER;
  }

  syncIfDue(nowIso: string): Promise<SyncRunSummary | null> {
    return runDailyIfDue(this.store, FUEL_PRICE_JOB, nowIso, () => this.run());
  }

  run(): Promise<SyncRunSummary> {
    return runRecorded(this.store, FUEL_PRICE_JOB, async () => {
      if (!this.config.opnetApiKey) throw new Error('opinet_api_key_missing');
      const prices = await fetchFuelPrices(this.transport, this.config.opnetApiKey);
      // A day with nothing usable must not count as done, or the daily gate would wait until tomorrow.
      if (prices.length === 0) throw new Error('opinet_no_prices');
      return { fetched: prices.length, upserted: await this.store.upsertFuelPrices(prices) };
    });
  }
}
