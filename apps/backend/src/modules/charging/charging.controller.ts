import { Controller, Post, Body } from '@nestjs/common';
import {
  ChargeCostService,
  ChargeType,
  HourlyChargeSlice,
  TariffBand,
} from './charge-cost.service';

@Controller('charging')
export class ChargingController {
  constructor(private readonly chargeCostService: ChargeCostService) {}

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
