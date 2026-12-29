import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { DatabaseModule } from '../../database/database.module';
import { FetchHttpTransport } from './http/http-transport';
import { InMemoryKvStore, OAuthStateDirectory, RedisKvStore, type KvStore } from './oauth/oauth-state.store';
import { TeslaOAuthController } from './oauth/tesla-oauth.controller';
import {
  InMemoryTeslaAccountRepository,
  PostgresTeslaAccountRepository,
  type TeslaAccountRepository,
} from './oauth/tesla-account.repository';
import { TeslaIdTokenVerifier } from './oauth/tesla-id-token.verifier';
import { TeslaOAuthService } from './oauth/tesla-oauth.service';
import { ProviderFetchHttpTransport } from '../users/provider-http';
import { TeslaPublicKeyService } from './public-key/tesla-public-key.service';
import { loadTeslaConfig, type TeslaConfig } from './tesla.config';
import { TeslaCommandService } from './commands/tesla-command.service';
import { VehicleControlsService } from './controls/vehicle-controls.service';
import { FleetTelemetryClient } from './fleet/fleet-api.client';
import { TeslaTokenRefreshWorker } from './oauth/tesla-token-refresh.worker';
import { TeslaVehicleSyncService } from './vehicles/tesla-vehicle-sync.service';
import {
  HTTP_TRANSPORT,
  OAUTH_KV,
  POSTGRES_POOL,
  TELEMETRY_DISCONNECT_STORE,
  TELEMETRY_REPOSITORY,
  TESLA_ACCOUNT_REPOSITORY,
  TESLA_CONFIG,
  VEHICLE_CREDENTIAL_LOOKUP,
  VEHICLE_FLAG_STORE,
  VEHICLE_STATE_CACHE,
} from './tesla.tokens';
import { InMemoryTelemetryRepository, PostgresTelemetryRepository } from './telemetry/telemetry.repository';
import { DestinationFeed } from './telemetry/destination-feed';
import { TelemetryIngestionService, InMemoryVehicleStateCache } from './telemetry/telemetry-ingestion.service';
import { RedisVehicleStateCache } from './telemetry/redis-vehicle-state.cache';
import { TelemetryWorkerService } from './telemetry/telemetry-worker.service';
import { NestTelemetryDisconnectStore } from './virtual-key/telemetry-disconnect.store';
import { NestVehicleCredentialLookup } from './virtual-key/vehicle-credential.lookup';
import { NestVehicleFlagStore } from './virtual-key/vehicle-flag.store';
import { TeslaUsageService } from './usage/tesla-usage.service';
import { VirtualKeyController } from './virtual-key/virtual-key.controller';
import { VirtualKeyService } from './virtual-key/virtual-key.service';

@Module({
  imports: [DatabaseModule],
  controllers: [TeslaOAuthController, VirtualKeyController],
  providers: [
    {
      provide: TESLA_CONFIG,
      useFactory: () => loadTeslaConfig(process.env),
    },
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
    { provide: TELEMETRY_DISCONNECT_STORE, useClass: NestTelemetryDisconnectStore },
    FleetTelemetryClient,
    {
      provide: TeslaIdTokenVerifier,
      inject: [TESLA_CONFIG],
      useFactory: (config: TeslaConfig) => new TeslaIdTokenVerifier(config, new ProviderFetchHttpTransport()),
    },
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
    DestinationFeed,
    TelemetryIngestionService,
    TelemetryWorkerService,
    TeslaUsageService,
    TeslaCommandService,
    VehicleControlsService,
    TeslaVehicleSyncService,
    TeslaTokenRefreshWorker,
  ],
  exports: [TELEMETRY_REPOSITORY, DestinationFeed, VirtualKeyService, TeslaPublicKeyService, TESLA_CONFIG, HTTP_TRANSPORT, TeslaCommandService, VehicleControlsService, TeslaVehicleSyncService, TeslaUsageService],
})
export class TeslaModule {}
