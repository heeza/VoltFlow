import { Inject, Injectable } from '@nestjs/common';
import type { HttpTransport } from '../tesla/http/http-transport';
import { HTTP_TRANSPORT } from '../tesla/tesla.tokens';
import { fetchStationPage, STATION_MAX_PAGES, STATION_PAGE_ROWS } from './data-go-kr.client';
import type { PublicDataConfig } from './public-data.config';
import { errorMessage } from './public-data-json';
import type { PublicDataStore } from './public-data.repository';
import { PUBLIC_DATA_CONFIG, PUBLIC_DATA_STORE } from './public-data.tokens';
import type { StationDraft, SyncJob, SyncRunSummary } from './public-data.types';
import { mergeChargerItems, providerCodeFor, providerRows } from './station-sync';
import { runDailyIfDue, runRecorded } from './sync-run';

export const STATION_SYNC_JOB: SyncJob = 'STATION_SYNC';
/** shortcut: 500 stations per statement is about 3,500 parameters, well under Postgres' 65,535. */
const STATION_BATCH_SIZE = 500;

/**
 * Docs/04 §2.1 step 1: keeps `kr_charging_stations` in step with the 환경부 charger feed.
 * The feed has one row per charger; this folds them into one station per `statId`.
 */
@Injectable()
export class StationSyncService {
  constructor(
    @Inject(PUBLIC_DATA_CONFIG) private readonly config: PublicDataConfig,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
    @Inject(PUBLIC_DATA_STORE) private readonly store: PublicDataStore,
  ) {}

  syncIfDue(nowIso: string): Promise<SyncRunSummary | null> {
    return runDailyIfDue(this.store, STATION_SYNC_JOB, nowIso, () => this.run());
  }

  /**
   * shortcut: upsert only. A station that leaves the feed keeps its last row; add a delete
   * step (keyed on `external_stat_id`) once closed stations actually matter.
   */
  run(): Promise<SyncRunSummary> {
    return runRecorded(this.store, STATION_SYNC_JOB, async () => {
      if (!this.config.dataGoKrServiceKey) throw new Error('data_go_kr_service_key_missing');
      const feed = await this.fetchStations(this.config.dataGoKrServiceKey);
      return { ...feed.counts, ...(await this.saveStations(feed.stations)) };
    });
  }

  /** Reads every page before writing, so chargers of one station that straddle a page break still meet. */
  private async fetchStations(serviceKey: string): Promise<{ stations: StationDraft[]; counts: Record<string, number> }> {
    const stations = new Map<string, StationDraft>();
    let fetched = 0;
    let skipped = 0;
    let pageNo = 1;
    for (; pageNo <= STATION_MAX_PAGES; pageNo += 1) {
      const page = await fetchStationPage(this.transport, this.config.stationSyncApiUrl, serviceKey, pageNo);
      fetched += page.items.length;
      skipped += mergeChargerItems(stations, page.items);
      // Done when the page is empty, or once the total the portal reports is reached. Without a
      // total, a short page is the last one. A short page with a larger total means the portal
      // capped numOfRows, so paging continues.
      if (page.items.length === 0 || (page.totalCount != null ? fetched >= page.totalCount : page.items.length < STATION_PAGE_ROWS)) {
        break;
      }
    }
    return {
      stations: [...stations.values()],
      counts: {
        pages: Math.min(pageNo, STATION_MAX_PAGES),
        fetched,
        stations: stations.size,
        skipped,
        pageCapReached: pageNo > STATION_MAX_PAGES ? 1 : 0,
      },
    };
  }

  /** Providers first, then stations in batches: one bad batch must not sink the rest. */
  private async saveStations(stations: StationDraft[]): Promise<Record<string, number>> {
    const providerIds = await this.store.ensureProviders(providerRows(stations));
    let upserted = 0;
    let failedBatches = 0;
    for (const batch of chunks(stations, STATION_BATCH_SIZE)) {
      const rows = batch.map((station) => ({
        providerId: providerIds.get(providerCodeFor(station)) ?? '',
        externalStatId: station.externalStatId,
        name: station.name,
        address: station.address,
        chargerType: station.chargerType,
        lat: station.lat,
        lng: station.lng,
      }));
      try {
        upserted += await this.store.upsertStations(rows);
      } catch (error) {
        failedBatches += 1;
        console.error('station_sync_batch_failed', {
          statIds: rows.slice(0, 5).map((row) => row.externalStatId),
          error: errorMessage(error),
        });
      }
    }
    return { upserted, failedBatches };
  }
}

function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}
