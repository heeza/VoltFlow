import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import type { PublicDataConfig } from './public-data.config';
import { errorMessage } from './public-data-json';
import { PUBLIC_DATA_CONFIG } from './public-data.tokens';
import { StationSyncService } from './station-sync.service';
import { startTicker } from './sync-run';

/**
 * Syncs the 환경부 charger feed once per KST day after 04:00. Off unless
 * STATION_SYNC_WORKER_ENABLED=true, and it also needs DATA_GO_KR_SERVICE_KEY and Postgres.
 */
@Injectable()
export class StationSyncWorker implements OnModuleInit, OnModuleDestroy {
  private stop: (() => void) | null = null;
  private running = false;

  constructor(
    @Inject(PUBLIC_DATA_CONFIG) private readonly config: PublicDataConfig,
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
    private readonly sync: StationSyncService,
  ) {}

  onModuleInit(): void {
    if (!this.config.stationSyncWorkerEnabled) return;
    if (!this.pool || !this.config.dataGoKrServiceKey) {
      console.error('station_sync_worker_not_started', { reason: this.pool ? 'service_key_missing' : 'postgres_not_configured' });
      return;
    }
    // The first check runs now, so a restart after 04:00 KST does not wait a whole tick.
    this.stop = startTicker(() => this.tick());
  }

  onModuleDestroy(): void {
    this.stop?.();
    this.stop = null;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.sync.syncIfDue(new Date().toISOString());
    } catch (error) {
      console.error('station_sync_failed', { error: errorMessage(error) });
    } finally {
      this.running = false;
    }
  }
}
