import { Controller, Post, Body, Get } from '@nestjs/common';
import {
  ChargeCostService,
  ChargeType,
  HourlyChargeSlice,
  TariffBand,
} from './charge-cost.service';

@Controller('charging')
export class ChargingController {
  constructor(private readonly chargeCostService: ChargeCostService) {}

  /** Legacy presets. Current tariff rows are available at GET /kr-charging/providers. */
  @Get('kr-providers')
  getKoreanProviders() {
    return [
      { code: 'POWERCUBE', nameKo: '파워큐브', defaultAcOffPeakKrw: 189 },
      { code: 'KEPCO', nameKo: '한국전력(KEPCO)', defaultAcOffPeakKrw: 215 },
      { code: 'MOE', nameKo: '환경부', defaultDcFastKrw: 347.2 },
      { code: 'CHARGEEV', nameKo: '차지비', defaultAcOffPeakKrw: 229 },
      { code: 'EVERON', nameKo: '에버온', defaultAcOffPeakKrw: 219 },
      { code: 'SUPERCHARGER', nameKo: '테슬라 슈퍼차저', defaultDcFastKrw: 375 },
    ];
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
