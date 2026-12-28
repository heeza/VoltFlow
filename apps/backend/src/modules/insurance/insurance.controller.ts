import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Put } from '@nestjs/common';
import { uuid } from '../alerts/alert-input';
import { CurrentUserId } from '../auth/current-user.decorator';
import { InsuranceService } from './insurance.service';

/** 보험료 지킴이. The owner guard has checked the vehicle; every change answers with the whole new state. */
@Controller('vehicles/:vehicleId/insurance')
export class InsuranceController {
  constructor(private readonly insurance: InsuranceService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  view(@Param('vehicleId') vehicle: string) {
    return this.insurance.view(uuid(vehicle, 'vehicle_id'));
  }

  @Put()
  async save(@Param('vehicleId') vehicle: string, @CurrentUserId() user: string, @Body() body: unknown) {
    await this.insurance.save(uuid(vehicle, 'vehicle_id'), user, body);
    return this.view(vehicle);
  }

  @Post('check')
  @HttpCode(200)
  async check(@Param('vehicleId') vehicle: string, @Body() body: unknown) {
    await this.insurance.check(uuid(vehicle, 'vehicle_id'), body);
    return this.view(vehicle);
  }

  @Post('applied')
  @HttpCode(200)
  async applied(@Param('vehicleId') vehicle: string) {
    await this.insurance.apply(uuid(vehicle, 'vehicle_id'));
    return this.view(vehicle);
  }

  @Delete()
  @HttpCode(204)
  remove(@Param('vehicleId') vehicle: string, @CurrentUserId() user: string) {
    return this.insurance.remove(uuid(vehicle, 'vehicle_id'), user);
  }
}
