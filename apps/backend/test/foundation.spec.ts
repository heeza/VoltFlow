import 'reflect-metadata';
import { randomBytes } from 'crypto';
import { HttpException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { InMemoryVehicleAccess, NoDatabaseVehicleAccess, PostgresVehicleAccess } from '../src/modules/auth/vehicle-access';
import { VehicleOwnerGuard } from '../src/modules/auth/vehicle-owner.guard';
import { buildCommandBody } from '../src/modules/tesla/commands/tesla-command.catalog';
import { TeslaCommandService } from '../src/modules/tesla/commands/tesla-command.service';
import type { HttpRequest, HttpResponse, HttpTransport } from '../src/modules/tesla/http/http-transport';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import type { VehicleCredentialLookup } from '../src/modules/tesla/virtual-key/vehicle-credential.lookup';
import { parseVehicleList } from '../src/modules/tesla/vehicles/tesla-vehicle-sync.service';
import { unmetered } from './tesla-usage.fixture';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VEHICLE = '11111111-1111-4111-8111-111111111111';
const OTHER_VEHICLE = '22222222-2222-4222-8222-222222222222';
const VIN = '5YJ3E1EA7KF000001';

function httpContext(params: Record<string, string>, user?: { id: string }): ExecutionContext {
  const request = { headers: {}, params, user };
  return {
    getType: () => 'http',
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

async function rejectionStatus(promise: Promise<unknown>): Promise<number | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return error instanceof HttpException ? error.getStatus() : -1;
  }
}

describe('VehicleOwnerGuard', () => {
  const guard = (access = new InMemoryVehicleAccess().grant(USER, VEHICLE)) => new VehicleOwnerGuard(new Reflector(), access);

  it('lets the owner through and answers 404 for anyone else', async () => {
    expect(await guard().canActivate(httpContext({ vehicleId: VEHICLE }, { id: USER }))).toBe(true);
    expect(await rejectionStatus(guard().canActivate(httpContext({ vehicleId: OTHER_VEHICLE }, { id: USER })))).toBe(404);
  });

  it('ignores routes without a vehicleId and refuses a vehicle route with no user', async () => {
    expect(await guard().canActivate(httpContext({}))).toBe(true);
    expect(await rejectionStatus(guard().canActivate(httpContext({ vehicleId: VEHICLE })))).toBe(401);
  });

  it('fails closed with 503 when ownership cannot be checked in production', async () => {
    const closed = guard(new NoDatabaseVehicleAccess(false) as never);
    expect(await rejectionStatus(closed.canActivate(httpContext({ vehicleId: VEHICLE }, { id: USER })))).toBe(503);
  });

  it('never sends a non-UUID id to Postgres', async () => {
    const queries: unknown[] = [];
    const access = new PostgresVehicleAccess({ query: async (...args: unknown[]) => (queries.push(args), { rows: [{}] }) } as never);
    expect(await access.isOwner(USER, "1' OR '1'='1")).toBe(false);
    expect(await access.isOwner('demo-user', VEHICLE)).toBe(false);
    expect(queries).toHaveLength(0);
    expect(await access.isOwner(USER, VEHICLE)).toBe(true);
  });
});

describe('Tesla command catalog', () => {
  it('pins fixed params and validates caller params', () => {
    expect(buildCommandBody('frunk')).toEqual({ ok: true, body: { which_trunk: 'front' } });
    expect(buildCommandBody('charge_limit', { percent: 80, extra: 'dropped' })).toEqual({ ok: true, body: { percent: 80 } });
    expect(buildCommandBody('charge_limit', { percent: 120 })).toEqual({ ok: false, reason: 'invalid_param_percent' });
    expect(buildCommandBody('navigate_gps', { lat: 37.5, lon: 127 })).toMatchObject({
      ok: true, body: { type: 'share_ext_content_raw', value: { 'android.intent.extra.TEXT': '37.5,127' } },
    });
  });
});

describe('TeslaCommandService', () => {
  function setup(response: HttpResponse, enabled = true) {
    const calls: HttpRequest[] = [];
    const transport: HttpTransport = { request: async (input) => (calls.push(input), response) };
    const lookup: VehicleCredentialLookup = {
      findForDispatch: async (id) => (id === VEHICLE ? { vehicleRef: VIN, accessToken: 'tok', expiresAt: new Date(Date.now() + 60_000) } : null),
    };
    const config = loadTeslaConfig({
      NODE_ENV: 'test',
      TESLA_FLEET_API_ENABLED: enabled ? 'true' : 'false',
      TESLA_CLIENT_ID: 'client',
      TESLA_COMMAND_PROXY_URL: 'https://localhost:4443',
      TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    });
    return { service: new TeslaCommandService(config, transport, lookup, unmetered), calls };
  }

  it('posts an allowed command through the signing proxy', async () => {
    const { service, calls } = setup({ status: 200, body: '{"response":{"result":true,"reason":""}}' });
    const result = await service.send(VEHICLE, 'charge_limit', { percent: 80 });
    expect(result).toMatchObject({ dispatched: true, accepted: true });
    expect(calls[0].url).toBe(`https://localhost:4443/api/1/vehicles/${VIN}/command/set_charge_limit`);
    expect(JSON.parse(calls[0].body!)).toEqual({ percent: 80 });
  });

  it('refuses unknown commands and bad params before any network call', async () => {
    const { service, calls } = setup({ status: 200, body: '{}' });
    expect((await service.send(VEHICLE, 'remote_start_drive')).reason).toBe('unknown_command');
    expect((await service.send(VEHICLE, 'charge_limit', { percent: 10 })).reason).toBe('invalid_param_percent');
    expect(calls).toHaveLength(0);
  });

  it('maps an asleep vehicle and a Tesla refusal', async () => {
    expect((await setup({ status: 408, body: '' }).service.send(VEHICLE, 'lock')).reason).toBe('vehicle_asleep');
    const refused = await setup({ status: 200, body: '{"response":{"result":false,"reason":"user_present"}}' }).service.send(VEHICLE, 'lock');
    expect(refused).toMatchObject({ dispatched: true, accepted: false, reason: 'user_present' });
  });

  it('stays offline while live Tesla calls are disabled', async () => {
    const { service, calls } = setup({ status: 200, body: '{}' }, false);
    expect(await service.send(VEHICLE, 'lock')).toMatchObject({ dispatched: false, reason: 'live_tesla_api_disabled' });
    expect(calls).toHaveLength(0);
  });
});

describe('Tesla vehicle list parsing', () => {
  it('keeps rows with a valid VIN and numeric id, and skips the rest', () => {
    const raw = JSON.stringify({
      response: [
        { id: 100, vehicle_id: 200, vin: VIN.toLowerCase(), display_name: ' 붕붕이 ' },
        { id: 101, vin: 'NOT-A-VIN' },
        { vin: '5YJ3E1EA7KF000002' },
        { id: 300, vin: '5YJ3E1EA7KF000003', access_type: 'DRIVER' },
      ],
    });
    expect(parseVehicleList(raw)).toEqual([
      { vin: VIN, teslaVehicleId: '200', displayName: '붕붕이', isOwner: true },
      { vin: '5YJ3E1EA7KF000003', teslaVehicleId: '300', displayName: null, isOwner: false },
    ]);
    expect(parseVehicleList('not json')).toEqual([]);
  });
});
