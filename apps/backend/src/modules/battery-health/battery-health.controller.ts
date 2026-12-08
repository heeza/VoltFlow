import { Controller, Get, HttpException, Param, Query } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { parseVehicleId } from '../drives/drives-query';
import { BatteryHealthService } from './battery-health.service';

export const DEFAULT_HEALTH_DAYS = 180;
export const MAX_HEALTH_DAYS = 730;

export function parseDays(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_HEALTH_DAYS;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_HEALTH_DAYS) {
    throw new HttpException({ error: 'invalid_days' }, 400);
  }
  return value;
}

@Controller('vehicles')
export class BatteryHealthController {
  constructor(private readonly batteryHealth: BatteryHealthService) {}

  @Get(':vehicleId/battery-health')
  async getHealth(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query('days') days?: string,
  ) {
    return this.batteryHealth.getHealth(userId, parseVehicleId(vehicleId), parseDays(days), new Date().toISOString());
  }
}
