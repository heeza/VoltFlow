import { Controller, Get, Param, Post, Body } from '@nestjs/common';

export type VehicleSleepState =
  | 'ASLEEP'
  | 'ONLINE_IDLE'
  | 'DRIVING'
  | 'CHARGING'
  | 'SERVICE_MODE';

@Controller('vehicles')
export class VehiclesController {
  /**
   * Sleep Guard 적용 상태 조회:
   * 차량이 ASLEEP 상태일 때는 Tesla Fleet API wake_up을 절대 호출하지 않고
   * 캐시된 마지막 Telemetry 스냅샷을 반환한다.
   */
  @Get(':vehicleId/state')
  getCachedState(@Param('vehicleId') vehicleId: string) {
    return {
      vehicleId,
      state: 'ASLEEP' as VehicleSleepState,
      wakeUpTriggered: false,
      sleepGuardActive: true,
      batteryLevel: 78,
      realWorldRangeKm: 342,
      epaRangeKm: 389,
      chargeState: 'Disconnected',
      sentryMode: false,
      locked: true,
      bleLocalName: 'S4a8c2e9f1b7d03a1C',
      lastSeenAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    };
  }

  /**
   * Cloud Fallback 명령 엔드포인트 (BLE 제어 실패 또는 원거리 제어 시 호출)
   */
  @Post(':vehicleId/commands/:command')
  sendCloudCommand(
    @Param('vehicleId') vehicleId: string,
    @Param('command') command: string,
    @Body() payload: Record<string, unknown>,
  ) {
    return {
      vehicleId,
      command,
      transport: 'CLOUD_PROXY',
      status: 'QUEUED',
      payload,
      note: 'Tesla Vehicle Command Proxy 연동 대기 중 (Phase 1 스캐폴딩)',
    };
  }
}
