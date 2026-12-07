import { Global, Module, type OnModuleDestroy } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { loadTeslaConfig } from '../modules/tesla/tesla.config';
import { POSTGRES_POOL } from './database.tokens';

@Injectable()
class PostgresLifecycle implements OnModuleDestroy {
  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool | null) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}

/**
 * Owns the single PostgreSQL pool so domain modules (telemetry, charging, ...)
 * share one connection budget instead of each opening their own.
 */
@Global()
@Module({
  providers: [
    {
      provide: POSTGRES_POOL,
      useFactory: (): Pool | null => {
        const config = loadTeslaConfig(process.env);
        if (config.persistence !== 'postgres' || !config.databaseUrl) return null;
        return new Pool({
          connectionString: config.databaseUrl,
          max: 10,
          application_name: 'voltflow',
        });
      },
    },
    PostgresLifecycle,
  ],
  exports: [POSTGRES_POOL],
})
export class DatabaseModule {}
