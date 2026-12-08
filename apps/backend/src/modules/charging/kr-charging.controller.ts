import { Controller, Get } from '@nestjs/common';
import { KrChargingProviderService } from './kr-charging-provider.service';

@Controller('kr-charging')
export class KrChargingController {
  constructor(private readonly providers: KrChargingProviderService) {}

  @Get('providers')
  listProviders() {
    return this.providers.list();
  }
}
