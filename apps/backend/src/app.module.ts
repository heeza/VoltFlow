import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { AuthModule } from './modules/auth/auth.module';
import { BatteryHealthModule } from './modules/battery-health/battery-health.module';
import { AutomationEvaluatorService } from './modules/automation/automation-evaluator.service';
import { ChargingModule } from './modules/charging/charging.module';
import { DrivesModule } from './modules/drives/drives.module';
import { HealthController } from './modules/health/health.controller';
import { NavBridgeController } from './modules/nav-bridge/nav-bridge.controller';
import { NavBridgeService } from './modules/nav-bridge/nav-bridge.service';
import { TempKeysModule } from './modules/temp-keys/temp-keys.module';
import { TeslaModule } from './modules/tesla/tesla.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';

@Module({
  imports: [AuthModule, DatabaseModule, ChargingModule, TeslaModule, AlertsModule, VehiclesModule, DrivesModule, BatteryHealthModule, TempKeysModule],
  controllers: [HealthController, NavBridgeController],
  providers: [NavBridgeService, AutomationEvaluatorService],
})
export class AppModule {}
