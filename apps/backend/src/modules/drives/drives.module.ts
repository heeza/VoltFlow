import { Module } from '@nestjs/common';
import { LocationViewModule } from '../location-consent/location-view.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { DrivesController } from './drives.controller';
import { InMemoryDrivesStore, PostgresDrivesStore } from './drives.repository';
import { DrivesService } from './drives.service';
import { DRIVES_STORE } from './drives.tokens';

@Module({
  imports: [LocationViewModule, SubscriptionsModule],
  controllers: [DrivesController],
  providers: [
    {
      provide: DRIVES_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => (pool ? new PostgresDrivesStore(pool) : new InMemoryDrivesStore()),
    },
    DrivesService,
  ],
  exports: [DrivesService],
})
export class DrivesModule {}
