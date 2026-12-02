import { Controller, Param, Post, Body } from '@nestjs/common';
import { NavBridgeService } from './nav-bridge.service';

@Controller('vehicles/:vehicleId/nav')
export class NavBridgeController {
  constructor(private readonly navBridgeService: NavBridgeService) {}

  @Post('share')
  shareDestination(
    @Param('vehicleId') vehicleId: string,
    @Body() body: { sharedText: string },
  ) {
    const parsed = this.navBridgeService.parseSharedInput(body.sharedText ?? '');
    return {
      vehicleId,
      parsed,
      teslaCommand: parsed.lat && parsed.lng ? 'navigation_gps_request' : 'navigation_request',
      status: 'READY_TO_DISPATCH',
    };
  }
}
