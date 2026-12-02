import { describe, it, expect } from 'vitest';
import { ChargeCostService, TariffBand } from '../src/modules/charging/charge-cost.service';
import { NavBridgeService } from '../src/modules/nav-bridge/nav-bridge.service';
import { AutomationEvaluatorService } from '../src/modules/automation/automation-evaluator.service';

describe('ChargeCostService (한국형 TOU 충전비 자동 정산)', () => {
  const service = new ChargeCostService();

  const powercubeTouTariffs: TariffBand[] = [
    { touBand: 'OFF_PEAK', startHour: 23, endHour: 9, pricePerKwh: 189 },
    { touBand: 'MID_PEAK', startHour: 9, endHour: 11, pricePerKwh: 265 },
    { touBand: 'ON_PEAK', startHour: 11, endHour: 23, pricePerKwh: 310 },
  ];

  it('심야 경부하(23~09시)와 최대부하(22시)가 걸친 AC 완속 충전비를 정확히 분할 정산한다', () => {
    const result = service.calculateChargeCost({
      chargeType: 'AC_SLOW',
      slices: [
        { hourKst: 22, energyAddedKwh: 4.5 }, // 4.5 / 0.9 = 5.0 kWh * 310원 = 1,550원
        { hourKst: 23, energyAddedKwh: 9.0 }, // 9.0 / 0.9 = 10.0 kWh * 189원 = 1,890원
        { hourKst: 0, energyAddedKwh: 9.0 },  // 9.0 / 0.9 = 10.0 kWh * 189원 = 1,890원
      ],
      tariffs: powercubeTouTariffs,
    });

    expect(result.energyAddedKwh).toBe(22.5);
    expect(result.energyBilledKwh).toBe(25);
    expect(result.totalCostKrw).toBe(5330);
    expect(result.gasSavingsKrw).toBeGreaterThan(10000);
    expect(result.breakdown).toHaveLength(3);
  });
});

describe('NavBridgeService (국내 내비게이션 링크 파서)', () => {
  const service = new NavBridgeService();

  it('티맵 공유 URL에서 목표 좌표와 장소명을 추출한다', () => {
    const res = service.parseSharedInput(
      'https://s.tmap.co.kr/route?goalX=127.0276&goalY=37.4979&goalName=강남역',
    );
    expect(res.source).toBe('TMAP');
    expect(res.lat).toBe(37.4979);
    expect(res.lng).toBe(127.0276);
    expect(res.queryText).toBe('강남역');
  });

  it('카카오맵 공유 URL을 인식한다', () => {
    const res = service.parseSharedInput('https://map.kakao.com/?q=판교역&lat=37.3947&lng=127.1112');
    expect(res.source).toBe('KAKAO');
    expect(res.lat).toBe(37.3947);
    expect(res.lng).toBe(127.1112);
  });

  it('직접 입력된 위경도 문자열을 파싱한다', () => {
    const res = service.parseSharedInput('37.5665, 126.9780');
    expect(res.source).toBe('COORDINATES');
    expect(res.lat).toBe(37.5665);
    expect(res.lng).toBe(126.978);
  });
});

describe('AutomationEvaluatorService (복합 조건부 자동화 엔진)', () => {
  const service = new AutomationEvaluatorService();

  it('집 주차 + SOC 50% 이하 + 충전기 미연결 복합 조건을 정확히 판별한다', () => {
    const conditions = [
      { field: 'locationType' as const, op: '==' as const, value: 'HOME' },
      { field: 'soc' as const, op: '<=' as const, value: 50 },
      { field: 'chargeState' as const, op: '==' as const, value: 'Disconnected' },
    ];

    expect(
      service.evaluateAll(conditions, {
        locationType: 'HOME',
        soc: 42,
        chargeState: 'Disconnected',
        outsideTempC: 12,
        sentryMode: false,
      }),
    ).toBe(true);

    expect(
      service.evaluateAll(conditions, {
        locationType: 'HOME',
        soc: 42,
        chargeState: 'Charging',
        outsideTempC: 12,
        sentryMode: false,
      }),
    ).toBe(false);
  });

  it('외부 기온 5도 이하 출근 공조기 루틴 조건을 판별한다', () => {
    const conditions = [
      { field: 'outsideTempC' as const, op: '<=' as const, value: 5 },
    ];

    expect(
      service.evaluateAll(conditions, {
        locationType: 'HOME',
        soc: 80,
        chargeState: 'Complete',
        outsideTempC: 2.5,
        sentryMode: false,
      }),
    ).toBe(true);
  });
});
