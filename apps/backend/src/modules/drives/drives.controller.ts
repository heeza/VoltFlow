import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { decodeCursor, parseDateRange, parseDriveId, parseLimit, parseVehicleId } from './drives-query';
import { DrivesService } from './drives.service';

@Controller('vehicles')
export class DrivesController {
  constructor(private readonly drives: DrivesService) {}

  @Get(':vehicleId/drives')
  async list(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.drives.list(
      userId,
      parseVehicleId(vehicleId),
      parseDateRange(from, to),
      parseLimit(limit),
      decodeCursor(cursor),
    );
  }

  @Get(':vehicleId/drives/summary')
  async summary(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.drives.summarize(userId, parseVehicleId(vehicleId), parseDateRange(from, to));
  }

  @Get(':vehicleId/drives/:driveId/path')
  async path(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Param('driveId') driveId: string,
  ) {
    return this.drives.path(userId, parseVehicleId(vehicleId), parseDriveId(driveId));
  }
}
