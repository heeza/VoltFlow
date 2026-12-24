import { Body, Controller, Get, Header, Param, Patch, Query, UseInterceptors } from '@nestjs/common';
import { parseExportRange } from '../common/csv';
import { CurrentUserId } from '../auth/current-user.decorator';
import { LocationViewInterceptor } from '../location-consent/location-view.interceptor';
import { ChargeHistoryService } from './charge-history.service';
import { ChargeTariffService } from './charge-tariff.service';

/**
 * Charge history of one vehicle. The global VehicleOwnerGuard owner-checks every
 * route with a `:vehicleId` param, so these two need no check of their own.
 */
@Controller('vehicles')
export class ChargeHistoryController {
  constructor(private readonly history: ChargeHistoryService) {}

  @UseInterceptors(LocationViewInterceptor)
  @Get(':vehicleId/charges')
  listCharges(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.history.listCharges(userId, vehicleId, query);
  }

  @Get(':vehicleId/charges/monthly-summary')
  monthlySummary(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query('month') month: unknown,
  ) {
    return this.history.monthlySummary(userId, vehicleId, month);
  }

  @UseInterceptors(LocationViewInterceptor)
  @Get(':vehicleId/charges/export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="voltflow-charges.csv"')
  @Header('Cache-Control', 'no-store')
  exportCsv(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Query('from') from: unknown,
    @Query('to') to: unknown,
  ) {
    return this.history.exportCsv(userId, vehicleId, parseExportRange(from, to));
  }
}

/** No `:vehicleId` here, so ChargeTariffService checks ownership and answers 404. */
@Controller('charges')
export class ChargeTariffController {
  constructor(private readonly tariff: ChargeTariffService) {}

  @Patch(':chargeId/tariff')
  overrideTariff(
    @CurrentUserId() userId: string,
    @Param('chargeId') chargeId: string,
    @Body() body: unknown,
  ) {
    return this.tariff.applyOverride(userId, chargeId, body);
  }
}
