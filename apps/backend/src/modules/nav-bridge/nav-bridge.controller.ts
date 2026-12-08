import { Body, Controller, Header, HttpCode, HttpException, Param, Post } from '@nestjs/common';
import { NavBridgeError } from './nav-bridge.errors';
import { NavBridgeService } from './nav-bridge.service';

const MAX_SHARED_TEXT = 2000;

@Controller('vehicles/:vehicleId/nav')
export class NavBridgeController {
  constructor(private readonly navBridge: NavBridgeService) {}

  @Post('share')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async share(@Param('vehicleId') vehicleId: string, @Body() body: unknown) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(vehicleId ?? '')) throw new HttpException({ error: 'invalid_vehicle_id' }, 400);
    const { sharedText, dryRun } = readShareRequest(body);
    try {
      return await this.navBridge.share(vehicleId, sharedText, dryRun);
    } catch (error) {
      if (error instanceof NavBridgeError) throw new HttpException({ error: error.code }, error.httpStatus);
      throw error;
    }
  }
}

/** No class-validator in this project, so the request shape is checked here by hand. */
function readShareRequest(body: unknown): { sharedText: string; dryRun: boolean } {
  const { sharedText, dryRun } = (body ?? {}) as { sharedText?: unknown; dryRun?: unknown };
  if (typeof sharedText !== 'string' || !sharedText.trim() || sharedText.length > MAX_SHARED_TEXT) {
    throw new HttpException({ error: 'invalid_shared_text' }, 400);
  }
  if (dryRun !== undefined && typeof dryRun !== 'boolean') throw new HttpException({ error: 'invalid_dry_run' }, 400);
  return { sharedText, dryRun: dryRun === true };
}
