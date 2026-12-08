import { Controller, Post, Body, Get } from '@nestjs/common';
import {
  ChargeCostService,
  ChargeType,
  HourlyChargeSlice,
  TariffBand,
} from './charge-cost.service';
import { KrChargingProviderService } from './kr-charging-provider.service';

@Controller('charging')
export class ChargingController {
  constructor(
    private readonly chargeCostService: ChargeCostService,
    private readonly providers: KrChargingProviderService,
  ) {}

  /** Alias kept for the clients that already call it; see GET /kr-charging/providers. */
  @Get('kr-providers')
  getKoreanProviders() {
    return this.providers.list();
  }

  @Post('simulate-cost')
  simulateCost(
    @Body()
    body: {
      chargeType: ChargeType;
      slices: HourlyChargeSlice[];
      tariffs: TariffBand[];
    },
  ) {
    return this.chargeCostService.calculateChargeCost(body);
  }
}
