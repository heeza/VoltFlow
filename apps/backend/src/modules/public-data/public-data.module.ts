import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { FuelPriceService } from './fuel-price.service';
import { FuelPriceWorker } from './fuel-price.worker';
import { loadPublicDataConfig } from './public-data.config';
import { PublicDataController } from './public-data.controller';
import { InMemoryPublicDataStore, PostgresPublicDataStore } from './public-data.repository';
import { PUBLIC_DATA_CONFIG, PUBLIC_DATA_STORE } from './public-data.tokens';
import { StationSyncService } from './station-sync.service';
import { StationSyncWorker } from './station-sync.worker';
import { TeslaModule } from '../tesla/tesla.module';

/** Korean public data (charging stations, fuel prices). Both sync workers are off by default. */
@Module({
  // HTTP_TRANSPORT: the same injected transport and timeout discipline as the Tesla clients.
  imports: [TeslaModule],
  controllers: [PublicDataController],
  providers: [
    { provide: PUBLIC_DATA_CONFIG, useFactory: () => loadPublicDataConfig(process.env) },
    {
      provide: PUBLIC_DATA_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => (pool ? new PostgresPublicDataStore(pool) : new InMemoryPublicDataStore()),
    },
    StationSyncService,
    FuelPriceService,
    StationSyncWorker,
    FuelPriceWorker,
  ],
  exports: [FuelPriceService],
})
export class PublicDataModule {}
