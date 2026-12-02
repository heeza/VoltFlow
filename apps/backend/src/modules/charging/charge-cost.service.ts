import { Injectable } from '@nestjs/common';

export type ChargeType = 'AC_SLOW' | 'DC_FAST' | 'SUPERCHARGER';

export interface HourlyChargeSlice {
  /** KST 기준 시간 (0~23) */
  hourKst: number;
  /** 해당 시간대에 차량 배터리에 유입된 전력량 (kWh) */
  energyAddedKwh: number;
}

export interface TariffBand {
  touBand: 'OFF_PEAK' | 'MID_PEAK' | 'ON_PEAK' | 'FLAT';
  startHour: number;
  endHour: number;
  pricePerKwh: number;
}

export interface ChargeCostResult {
  energyAddedKwh: number;
  energyBilledKwh: number;
  efficiencyFactor: number;
  totalCostKrw: number;
  averageUnitPriceKrw: number;
  gasSavingsKrw: number;
  breakdown: Array<{
    touBand: string;
    hourKst: number;
    billedKwh: number;
    unitPriceKrw: number;
    costKrw: number;
  }>;
}

@Injectable()
export class ChargeCostService {
  /** 기본 충전 효율 (AC 완속 ~90%, DC 급속/슈퍼차저 ~95%) */
  getDefaultEfficiency(chargeType: ChargeType): number {
    return chargeType === 'AC_SLOW' ? 0.9 : 0.95;
  }

  /**
   * 한국형 시간대별(TOU) 충전비 및 내연기관 대비 유류비 절감액 정산
   */
  calculateChargeCost(params: {
    chargeType: ChargeType;
    slices: HourlyChargeSlice[];
    tariffs: TariffBand[];
    efficiencyOverride?: number;
    evEfficiencyKmPerKwh?: number; // 기본 5.5 km/kWh
    iceFuelEconomyKmPerL?: number; // 비교 동급 가솔린 연비 기본 11 km/L
    gasolinePriceKrwPerL?: number; // 기본 1,680원/L
  }): ChargeCostResult {
    const efficiency =
      params.efficiencyOverride ?? this.getDefaultEfficiency(params.chargeType);
    const evKmPerKwh = params.evEfficiencyKmPerKwh ?? 5.5;
    const iceKmPerL = params.iceFuelEconomyKmPerL ?? 11;
    const gasPrice = params.gasolinePriceKrwPerL ?? 1680;

    let energyAddedKwh = 0;
    let energyBilledKwh = 0;
    let totalCostExact = 0;
    const breakdown: ChargeCostResult['breakdown'] = [];

    for (const slice of params.slices) {
      if (slice.energyAddedKwh <= 0) continue;

      const tariff = this.findTariffForHour(slice.hourKst, params.tariffs);
      const billedKwh = slice.energyAddedKwh / efficiency;
      const sliceCost = billedKwh * tariff.pricePerKwh;

      energyAddedKwh += slice.energyAddedKwh;
      energyBilledKwh += billedKwh;
      totalCostExact += sliceCost;

      breakdown.push({
        touBand: tariff.touBand,
        hourKst: slice.hourKst,
        billedKwh: Number(billedKwh.toFixed(3)),
        unitPriceKrw: tariff.pricePerKwh,
        costKrw: Math.round(sliceCost),
      });
    }

    const totalCostKrw = Math.round(totalCostExact);
    const averageUnitPriceKrw =
      energyBilledKwh > 0
        ? Number((totalCostExact / energyBilledKwh).toFixed(2))
        : 0;

    // 동일 주행가능거리 기준 동급 가솔린 차량 주유비 대비 절감액
    const equivalentDistanceKm = energyAddedKwh * evKmPerKwh;
    const equivalentGasCostKrw = (equivalentDistanceKm / iceKmPerL) * gasPrice;
    const gasSavingsKrw = Math.max(0, Math.round(equivalentGasCostKrw - totalCostKrw));

    return {
      energyAddedKwh: Number(energyAddedKwh.toFixed(3)),
      energyBilledKwh: Number(energyBilledKwh.toFixed(3)),
      efficiencyFactor: efficiency,
      totalCostKrw,
      averageUnitPriceKrw,
      gasSavingsKrw,
      breakdown,
    };
  }

  private findTariffForHour(hourKst: number, tariffs: TariffBand[]): TariffBand {
    const matched = tariffs.find((t) => {
      if (t.startHour < t.endHour) {
        return hourKst >= t.startHour && hourKst < t.endHour;
      }
      // 자정을 넘는 구간 (예: 23시 ~ 익일 09시)
      return hourKst >= t.startHour || hourKst < t.endHour;
    });

    if (matched) return matched;
    return tariffs[0] ?? { touBand: 'FLAT', startHour: 0, endHour: 24, pricePerKwh: 320 };
  }
}
