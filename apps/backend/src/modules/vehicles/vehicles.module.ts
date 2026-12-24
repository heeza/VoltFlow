import { Module } from '@nestjs/common';
import { LocationViewModule } from '../location-consent/location-view.module';
import { RedisVehicleStateCache } from '../tesla/telemetry/redis-vehicle-state.cache';
import { TeslaModule } from '../tesla/tesla.module';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla/tesla.tokens';
import { VehicleStateService } from './vehicle-state.service';
import { VehiclesController } from './vehicles.controller';
import { VEHICLE_STATE_READER } from './vehicles.tokens';

@Module({
  imports: [LocationViewModule, TeslaModule],
  controllers: [VehiclesController],
  providers: [
    {
      provide: VEHICLE_STATE_READER,
      inject: [TESLA_CONFIG],
      // Reads whatever the telemetry worker cached; with no REDIS_URL it reads nothing and the DB path answers.
      useFactory: (config: TeslaConfig) => new RedisVehicleStateCache(config),
    },
    VehicleStateService,
  ],
  exports: [VehicleStateService],
})
export class VehiclesModule {}
