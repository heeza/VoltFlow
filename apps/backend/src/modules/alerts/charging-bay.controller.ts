import { Controller, Get, Header, Inject, Param, UseInterceptors } from '@nestjs/common';
import { LocationViewInterceptor } from '../location-consent/location-view.interceptor';
import { uuid } from './alert-input';
import { SAFETY_ALERT_STORE } from './alerts.tokens';
import type { SafetyAlertStore } from './safety-alert.repository';

@Controller('vehicles/:vehicleId/charging-bay')
export class ChargingBayController {
  constructor(@Inject(SAFETY_ALERT_STORE) private readonly store: SafetyAlertStore) {}

  /** `bay` is null once the car has driven off, or when it has not charged since it was parked. */
  @UseInterceptors(LocationViewInterceptor)
  @Get()
  @Header('Cache-Control', 'no-store')
  async current(@Param('vehicleId') vehicleId: string) {
    return { bay: await this.store.loadBayStay(uuid(vehicleId, 'vehicle_id'), new Date().toISOString()) };
  }
}
