import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { WarrantyController } from './warranty.controller';
import { WarrantyService } from './warranty.service';
import { InMemoryWarrantyStore, PostgresWarrantyStore, WARRANTY_STORE } from './warranty.store';
import { WarrantyWorker } from './warranty.worker';

@Module({
  controllers: [WarrantyController],
  providers: [
    {
      provide: WARRANTY_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => (pool ? new PostgresWarrantyStore(pool) : new InMemoryWarrantyStore()),
    },
    WarrantyService,
    WarrantyWorker,
  ],
})
export class WarrantyModule {}
