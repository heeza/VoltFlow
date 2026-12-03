import { Module } from '@nestjs/common';
import { HealthController } from './modules/health/health.controller';
import { VehiclesController } from './modules/vehicles/vehicles.controller';
import { ChargingController } from './modules/charging/charging.controller';
import { ChargeCostService } from './modules/charging/charge-cost.service';
import { NavBridgeController } from './modules/nav-bridge/nav-bridge.controller';
import { NavBridgeService } from './modules/nav-bridge/nav-bridge.service';
import { AutomationEvaluatorService } from './modules/automation/automation-evaluator.service';
import { TeslaModule } from './modules/tesla/tesla.module';

@Module({
  imports: [TeslaModule],
  controllers: [
    HealthController,
    VehiclesController,
    ChargingController,
    NavBridgeController,
  ],
  providers: [
    ChargeCostService,
    NavBridgeService,
    AutomationEvaluatorService,
  ],
})
export class AppModule {}
