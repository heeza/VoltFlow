import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { uuid } from '../alerts/alert-input';
import { languageOf } from '../common/language';
import { WarrantyService } from './warranty.service';

/** 보증 지킴이. The owner guard has checked the vehicle; every change answers with the whole new state. */
@Controller('vehicles/:vehicleId/warranty')
export class WarrantyController {
  constructor(private readonly warranty: WarrantyService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  view(@Param('vehicleId') vehicle: string, @Headers('accept-language') accepted?: string) {
    return this.warranty.view(uuid(vehicle, 'vehicle_id'), languageOf(accepted));
  }

  @Put()
  async setDelivered(@Param('vehicleId') vehicle: string, @Body() body: unknown, @Headers('accept-language') accepted?: string) {
    await this.warranty.setDelivered(uuid(vehicle, 'vehicle_id'), body);
    return this.view(vehicle, accepted);
  }

  @Post('faults')
  @HttpCode(201)
  create(@Param('vehicleId') vehicle: string, @Body() body: unknown) {
    return this.warranty.create(uuid(vehicle, 'vehicle_id'), body);
  }

  @Put('faults/:faultId')
  async update(@Param('vehicleId') vehicle: string, @Param('faultId') fault: string, @Body() body: unknown, @Headers('accept-language') accepted?: string) {
    await this.warranty.update(uuid(vehicle, 'vehicle_id'), uuid(fault, 'fault_id'), body);
    return this.view(vehicle, accepted);
  }

  @Delete('faults/:faultId')
  @HttpCode(204)
  remove(@Param('vehicleId') vehicle: string, @Param('faultId') fault: string) {
    return this.warranty.remove(uuid(vehicle, 'vehicle_id'), uuid(fault, 'fault_id'));
  }

  /** Always Korean: Tesla Korea or the arbitration board reads it. */
  @Get('faults/:faultId/document')
  @Header('Cache-Control', 'no-store')
  document(@Param('vehicleId') vehicle: string, @Param('faultId') fault: string, @Query('kind') kind: unknown) {
    return this.warranty.document(uuid(vehicle, 'vehicle_id'), uuid(fault, 'fault_id'), kind);
  }
}
