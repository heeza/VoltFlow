import { Module } from '@nestjs/common';
import { RedisVehicleStateCache } from '../tesla/telemetry/redis-vehicle-state.cache';
import { TeslaModule } from '../tesla/tesla.module';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla/tesla.tokens';
import { LocationConsentController } from './location-consent.controller';
import { LOCATION_CACHE, LocationConsentService } from './location-consent.service';
import { LocationViewModule } from './location-view.module';

@Module({
  imports: [TeslaModule, LocationViewModule],
  controllers: [LocationConsentController],
  providers: [
    { provide: LOCATION_CACHE, inject: [TESLA_CONFIG], useFactory: (config: TeslaConfig) => new RedisVehicleStateCache(config) },
    LocationConsentService,
  ],
})
export class LocationConsentModule {}
