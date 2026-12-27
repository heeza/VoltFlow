import { Body, Controller, Delete, Get, Header, Headers, HttpCode, HttpException, Param, Post, Req } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { TEMP_KEY_SCOPES, type CreateTempKey, type TempKeyScope } from './temp-keys.repository';
import { languageOf } from '../common/language';
import { TEMP_KEY_PAGE_CSP, TEMP_KEY_PAGES } from './temp-key-page';
import { parseTempKeyToken, TempKeysService } from './temp-keys.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('vehicles/:vehicleId/temp-keys')
export class TempKeysController {
  constructor(private readonly service: TempKeysService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(@CurrentUserId() userId: string, @Param('vehicleId') vehicleId: string, @Body() body: unknown) {
    assertVehicle(userId, vehicleId);
    return this.service.create(userId, vehicleId, createInput(body));
  }

  @Get()
  async list(@CurrentUserId() userId: string, @Param('vehicleId') vehicleId: string) {
    assertVehicle(userId, vehicleId);
    return this.service.list(userId, vehicleId);
  }

  @Delete(':keyId')
  @HttpCode(204)
  async revoke(@CurrentUserId() userId: string, @Param('vehicleId') vehicleId: string, @Param('keyId') keyId: string) {
    assertVehicle(userId, vehicleId);
    assertKey(keyId);
    return this.service.revoke(userId, vehicleId, keyId);
  }

  @Get(':keyId/usage')
  async usage(@CurrentUserId() userId: string, @Param('vehicleId') vehicleId: string, @Param('keyId') keyId: string) {
    assertVehicle(userId, vehicleId);
    assertKey(keyId);
    return this.service.usage(userId, vehicleId, keyId);
  }
}

@Public()
@Controller('public/temp-keys/:token')
export class PublicTempKeysController {
  constructor(private readonly service: TempKeysService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async describe(@Param('token') token: string, @Req() request: { ip?: string; socket: { remoteAddress?: string } }) {
    return this.service.describe(parseTempKeyToken(token), request.ip ?? request.socket.remoteAddress ?? '');
  }

  @Post('command')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async command(
    @Param('token') token: string,
    @Body() body: unknown,
    @Req() request: { ip?: string; socket: { remoteAddress?: string } },
  ) {
    const value = asRecord(body)?.command;
    const command = isScope(value) ? value : null;
    return this.service.command(parseTempKeyToken(token), command, request.ip ?? request.socket.remoteAddress ?? '');
  }
}

/** The page a guest opens from the shared link. Served outside /api/v1 (see bootstrap.ts). */
@Public()
@Controller('k')
export class TempKeyPageController {
  @Get(':token')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Content-Security-Policy', TEMP_KEY_PAGE_CSP)
  page(@Headers('accept-language') accepted?: string): string {
    return TEMP_KEY_PAGES[languageOf(accepted)];
  }
}

function createInput(body: unknown): CreateTempKey {
  const { label, scopes, expiresInMinutes } = asRecord(body) ?? {};
  if (
    (label !== undefined && (typeof label !== 'string' || label.length > 120 || label.includes('\u0000'))) ||
    !Array.isArray(scopes) || !scopes.every(isScope) ||
    typeof expiresInMinutes !== 'number' || !Number.isInteger(expiresInMinutes) ||
    expiresInMinutes < 5 || expiresInMinutes > 10_080
  ) {
    throw new HttpException({ error: 'invalid_temp_key' }, 400);
  }
  return { label: label ?? null, scopes: [...new Set(scopes)], expiresInMinutes };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isScope(value: unknown): value is TempKeyScope {
  return TEMP_KEY_SCOPES.some((scope) => scope === value);
}

function assertVehicle(userId: string, vehicleId: string): void {
  if (userId.length !== 36 || !UUID.test(userId) || vehicleId.length !== 36 || !UUID.test(vehicleId)) {
    throw new HttpException({ error: 'vehicle_not_found' }, 404);
  }
}

function assertKey(keyId: string): void {
  if (keyId.length !== 36 || !UUID.test(keyId)) throw new HttpException({ error: 'temp_key_not_found' }, 404);
}
