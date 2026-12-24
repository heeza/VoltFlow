import { Controller, Get, Header, Param, Query, UseInterceptors } from '@nestjs/common';
import { parseExportRange } from '../common/csv';
import { CurrentUserId } from '../auth/current-user.decorator';
import { LocationViewInterceptor } from '../location-consent/location-view.interceptor';
import { decodeCursor, parseDateRange, parseDriveId, parseLimit, parseVehicleId } from './drives-query';
import { DrivesService } from './drives.service';

@Controller('vehicles')
export class DrivesController {
  constructor(private readonly drives: DrivesService) {}

  @UseInterceptors(LocationViewInterceptor)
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

  @UseInterceptors(LocationViewInterceptor)
  @Get(':vehicleId/drives/export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="voltflow-drives.csv"')
  @Header('Cache-Control', 'no-store')
  async exportCsv(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.drives.exportCsv(userId, parseVehicleId(vehicleId), parseExportRange(from, to));
  }

  @UseInterceptors(LocationViewInterceptor)
  @Get(':vehicleId/drives/:driveId/path')
  async path(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Param('driveId') driveId: string,
  ) {
    return this.drives.path(userId, parseVehicleId(vehicleId), parseDriveId(driveId));
  }
}
