import { Body, Controller, Get, Header, HttpCode, HttpException, Param, Post } from '@nestjs/common';
import { TeslaOAuthError } from '../oauth/tesla-oauth.service';
import { VirtualKeyService } from './virtual-key.service';

@Controller('vehicles/:vehicleId')
export class VirtualKeyController {
  constructor(private readonly virtualKeys: VirtualKeyService) {}

  @Get('virtual-key')
  @Header('Cache-Control', 'no-store')
  pairingLink(@Param('vehicleId') vehicleId: string) {
    try {
      return this.virtualKeys.pairingLink(vehicleId);
    } catch {
      throw new HttpException({ error: 'invalid_vehicle_id' }, 400);
    }
  }

  @Post('telemetry/enable')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async enable(
    @Param('vehicleId') vehicleId: string,
    @Body() body: { ownerApprovedInTeslaApp?: boolean },
  ) {
    try {
      return await this.virtualKeys.enableTelemetry(vehicleId, body?.ownerApprovedInTeslaApp === true);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (error instanceof TeslaOAuthError) throw new HttpException({ error: error.code }, error.httpStatus);
      const code = error instanceof Error && error.message === 'invalid_vehicle_id' ? 'invalid_vehicle_id' : 'telemetry_enable_failed';
      throw new HttpException({ error: code }, code === 'invalid_vehicle_id' ? 400 : 500);
    }
  }
}
