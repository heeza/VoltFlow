import { Body, Controller, Delete, Get, Header, HttpException, Put, Query } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { LocationConsentService } from './location-consent.service';

/** 위치정보법 제19조(동의), 제24조(철회, 일시 중지, 확인자료 열람). Every answer is open to every plan. */
@Controller('me')
export class LocationConsentController {
  constructor(private readonly consent: LocationConsentService) {}

  @Get('location-consent')
  @Header('Cache-Control', 'no-store')
  get(@CurrentUserId() userId: string) {
    return this.consent.get(userId);
  }

  @Put('location-consent')
  set(@CurrentUserId() userId: string, @Body() body: { status?: unknown }) {
    const status = body?.status;
    if (status !== 'AGREED' && status !== 'PAUSED') throw new HttpException({ error: 'invalid_location_consent' }, 400);
    return this.consent.change(userId, status);
  }

  @Delete('location-consent')
  withdraw(@CurrentUserId() userId: string) {
    return this.consent.change(userId, 'NONE');
  }

  @Get('location-records')
  @Header('Cache-Control', 'no-store')
  records(@CurrentUserId() userId: string, @Query('before') before?: string) {
    return this.consent.records(userId, before);
  }
}
