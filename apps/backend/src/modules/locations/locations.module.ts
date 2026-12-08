import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { LocationsController } from './locations.controller';
import { InMemorySavedLocationStore, PostgresSavedLocationStore } from './locations.repository';
import { LocationsService } from './locations.service';
import { SAVED_LOCATION_STORE } from './locations.tokens';

@Module({
  controllers: [LocationsController],
  providers: [
    {
      provide: SAVED_LOCATION_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) =>
        pool ? new PostgresSavedLocationStore(pool) : new InMemorySavedLocationStore(),
    },
    LocationsService,
  ],
  exports: [LocationsService],
})
export class LocationsModule {}
