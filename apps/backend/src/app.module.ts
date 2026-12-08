import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { AuthModule } from './modules/auth/auth.module';
import { AutomationEvaluatorService } from './modules/automation/automation-evaluator.service';
import { ChargingModule } from './modules/charging/charging.module';
import { HealthController } from './modules/health/health.controller';
import { NavBridgeController } from './modules/nav-bridge/nav-bridge.controller';
import { NavBridgeService } from './modules/nav-bridge/nav-bridge.service';
import { TeslaModule } from './modules/tesla/tesla.module';
import { VehiclesController } from './modules/vehicles/vehicles.controller';

@Module({
  imports: [AuthModule, DatabaseModule, ChargingModule, TeslaModule, AlertsModule],
  controllers: [HealthController, VehiclesController, NavBridgeController],
  providers: [NavBridgeService, AutomationEvaluatorService],
})
export class AppModule {}
