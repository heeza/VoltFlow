import { Module, type OnModuleDestroy } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { FetchHttpTransport } from './http/http-transport';
import { InMemoryKvStore, OAuthStateDirectory, RedisKvStore, type KvStore } from './oauth/oauth-state.store';
import { TeslaOAuthController } from './oauth/tesla-oauth.controller';
import {
  InMemoryTeslaAccountRepository,
  PostgresTeslaAccountRepository,
  type TeslaAccountRepository,
} from './oauth/tesla-account.repository';
import { TeslaOAuthService } from './oauth/tesla-oauth.service';
import { TeslaPublicKeyService } from './public-key/tesla-public-key.service';
import { loadTeslaConfig, type TeslaConfig } from './tesla.config';
import { FleetTelemetryClient } from './fleet/fleet-api.client';
import {
  HTTP_TRANSPORT,
  OAUTH_KV,
  POSTGRES_POOL,
  TELEMETRY_REPOSITORY,
  TESLA_ACCOUNT_REPOSITORY,
  TESLA_CONFIG,
  VEHICLE_CREDENTIAL_LOOKUP,
  VEHICLE_FLAG_STORE,
  VEHICLE_STATE_CACHE,
} from './tesla.tokens';
import { InMemoryTelemetryRepository, PostgresTelemetryRepository } from './telemetry/telemetry.repository';
import { TelemetryIngestionService, InMemoryVehicleStateCache } from './telemetry/telemetry-ingestion.service';
import { RedisVehicleStateCache } from './telemetry/redis-vehicle-state.cache';
import { TelemetryWorkerService } from './telemetry/telemetry-worker.service';
import { NestVehicleCredentialLookup } from './virtual-key/vehicle-credential.lookup';
import { NestVehicleFlagStore } from './virtual-key/vehicle-flag.store';
import { VirtualKeyController } from './virtual-key/virtual-key.controller';
import { VirtualKeyService } from './virtual-key/virtual-key.service';

@Injectable()
class PostgresLifecycle implements OnModuleDestroy {
  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool | null) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}

@Module({
  controllers: [TeslaOAuthController, VirtualKeyController],
  providers: [
    {
      provide: TESLA_CONFIG,
      useFactory: () => loadTeslaConfig(process.env),
    },
    {
      provide: POSTGRES_POOL,
      inject: [TESLA_CONFIG],
      useFactory: (config: TeslaConfig) => {
        if (config.persistence !== 'postgres' || !config.databaseUrl) return null;
        return new Pool({
          connectionString: config.databaseUrl,
          max: 5,
          application_name: 'voltflow-tesla',
        });
      },
    },
    PostgresLifecycle,
    { provide: HTTP_TRANSPORT, useClass: FetchHttpTransport },
    {
      provide: OAUTH_KV,
      inject: [TESLA_CONFIG],
      useFactory: (config: TeslaConfig): KvStore =>
        config.oauthStateStore === 'redis' ? new RedisKvStore(config) : new InMemoryKvStore(),
    },
    {
      provide: OAuthStateDirectory,
      inject: [OAUTH_KV],
      useFactory: (kv: KvStore) => new OAuthStateDirectory(kv),
    },
    {
      provide: TESLA_ACCOUNT_REPOSITORY,
      inject: [TESLA_CONFIG, POSTGRES_POOL],
      useFactory: (config: TeslaConfig, pool: Pool | null): TeslaAccountRepository =>
        config.persistence === 'postgres' && pool
          ? new PostgresTeslaAccountRepository(pool)
          : new InMemoryTeslaAccountRepository(),
    },
    { provide: VEHICLE_CREDENTIAL_LOOKUP, useClass: NestVehicleCredentialLookup },
    { provide: VEHICLE_FLAG_STORE, useClass: NestVehicleFlagStore },
    FleetTelemetryClient,
    TeslaOAuthService,
    VirtualKeyService,
    TeslaPublicKeyService,
    {
      provide: TELEMETRY_REPOSITORY,
      inject: [TESLA_CONFIG, POSTGRES_POOL],
      useFactory: (config: TeslaConfig, pool: Pool | null) =>
        config.persistence === 'postgres' && pool
          ? new PostgresTelemetryRepository(pool)
          : new InMemoryTelemetryRepository(),
    },
    {
      provide: VEHICLE_STATE_CACHE,
      inject: [TESLA_CONFIG],
      useFactory: (config: TeslaConfig) =>
        config.telemetryWorkerEnabled ? new RedisVehicleStateCache(config) : new InMemoryVehicleStateCache(),
    },
    TelemetryIngestionService,
    TelemetryWorkerService,
  ],
  exports: [TeslaPublicKeyService, TESLA_CONFIG],
})
export class TeslaModule {}
