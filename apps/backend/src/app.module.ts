import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { AuthModule } from './modules/auth/auth.module';
import { BatteryHealthModule } from './modules/battery-health/battery-health.module';
import { AutomationModule } from './modules/automation/automation.module';
import { ChargingModule } from './modules/charging/charging.module';
import { DrivesModule } from './modules/drives/drives.module';
import { HealthController } from './modules/health/health.controller';
import { InsuranceModule } from './modules/insurance/insurance.module';
import { LegalModule } from './modules/legal/legal.module';
import { LocationConsentModule } from './modules/location-consent/location-consent.module';
import { NavBridgeModule } from './modules/nav-bridge/nav-bridge.module';
import { TempKeysModule } from './modules/temp-keys/temp-keys.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PublicDataModule } from './modules/public-data/public-data.module';
import { TeslaModule } from './modules/tesla/tesla.module';
import { UsersModule } from './modules/users/users.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';
import { WarrantyModule } from './modules/warranty/warranty.module';

@Module({
  imports: [AuthModule, DatabaseModule, ChargingModule, TeslaModule, AlertsModule, VehiclesModule, DrivesModule, BatteryHealthModule, TempKeysModule, AutomationModule, NotificationsModule, UsersModule, NavBridgeModule, PublicDataModule, LegalModule, LocationConsentModule, WarrantyModule, InsuranceModule],
  controllers: [HealthController],
})
export class AppModule {}
