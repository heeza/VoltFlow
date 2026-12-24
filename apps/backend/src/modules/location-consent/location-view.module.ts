import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { DatabaseModule } from '../../database/database.module';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { LocationConsentStore } from './location-consent.store';

/** What LocationViewInterceptor needs. Every module with a route that shows a location imports it. */
@Module({
  imports: [DatabaseModule],
  providers: [
    { provide: LocationConsentStore, inject: [POSTGRES_POOL], useFactory: (pool: Pool | null) => new LocationConsentStore(pool) },
  ],
  exports: [LocationConsentStore],
})
export class LocationViewModule {}
