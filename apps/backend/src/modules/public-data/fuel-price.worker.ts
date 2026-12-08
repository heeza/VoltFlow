import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { FuelPriceService } from './fuel-price.service';
import { errorMessage } from './public-data-json';
import type { PublicDataConfig } from './public-data.config';
import { PUBLIC_DATA_CONFIG } from './public-data.tokens';
import { startTicker } from './sync-run';

/**
 * Refreshes the 오피넷 national fuel prices once per KST day after 04:00. Off unless
 * FUEL_PRICE_WORKER_ENABLED=true, and it also needs OPINET_API_KEY and Postgres.
 */
@Injectable()
export class FuelPriceWorker implements OnModuleInit, OnModuleDestroy {
  private stop: (() => void) | null = null;
  private running = false;

  constructor(
    @Inject(PUBLIC_DATA_CONFIG) private readonly config: PublicDataConfig,
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
    private readonly fuelPrice: FuelPriceService,
  ) {}

  onModuleInit(): void {
    if (!this.config.fuelPriceWorkerEnabled) return;
    if (!this.pool || !this.config.opnetApiKey) {
      console.error('fuel_price_worker_not_started', { reason: this.pool ? 'api_key_missing' : 'postgres_not_configured' });
      return;
    }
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
      await this.fuelPrice.syncIfDue(new Date().toISOString());
    } catch (error) {
      console.error('fuel_price_sync_failed', { error: errorMessage(error) });
    } finally {
      this.running = false;
    }
  }
}
