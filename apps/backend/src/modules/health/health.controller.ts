import { Public } from '../auth/public.decorator';
import { Controller, Get } from '@nestjs/common';

@Public()
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'voltflow-backend',
      timestamp: new Date().toISOString(),
    };
  }
}
