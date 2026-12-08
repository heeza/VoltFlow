import { Controller, Get, HttpException, Inject } from '@nestjs/common';
import type { PublicDataStore } from './public-data.repository';
import { PUBLIC_DATA_STORE } from './public-data.tokens';
import type { PublicDataStatus } from './public-data.types';

@Controller('public-data')
export class PublicDataController {
  constructor(@Inject(PUBLIC_DATA_STORE) private readonly store: PublicDataStore) {}

  /** Last sync run per job, the station count and the latest fuel price date. Bearer token required. */
  @Get('status')
  async status(): Promise<PublicDataStatus> {
    try {
      return await this.store.status();
    } catch {
      throw new HttpException({ error: 'public_data_status_unavailable' }, 503);
    }
  }
}
