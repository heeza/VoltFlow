import 'reflect-metadata';
import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { TeslaCommandResult, TeslaCommandService } from '../src/modules/tesla/commands/tesla-command.service';
import type { VehicleStateService } from '../src/modules/vehicles/vehicle-state.service';
import { VehiclesController } from '../src/modules/vehicles/vehicles.controller';

const VEHICLE = '11111111-1111-4111-8111-111111111111';

function controller(results: TeslaCommandResult[], wakeAccepted = true) {
  const calls: string[] = [];
  const commands = {
    send: async (_id: string, command: string) => (calls.push(`send:${command}`), results.shift()!),
    wakeUp: async () => (calls.push('wake'), { dispatched: true, accepted: wakeAccepted }),
  } as unknown as TeslaCommandService;
  return { calls, controller: new VehiclesController({} as VehicleStateService, commands, {} as never, {} as never) };
}

async function errorOf(promise: Promise<unknown>): Promise<{ status: number; body: unknown } | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return error instanceof HttpException ? { status: error.getStatus(), body: error.getResponse() } : null;
  }
}

describe('Cloud fallback commands', () => {
  it('rejects a command outside the catalog with 400 before calling Tesla', async () => {
    const { controller: c, calls } = controller([]);
    expect(await errorOf(c.command(VEHICLE, 'remote_start_drive', {}))).toEqual({ status: 400, body: { error: 'unknown_command' } });
    expect(calls).toEqual([]);
  });

  it('accepts only the two Model Y variants', async () => {
    const saved: string[] = [];
    const states = { setModelYVariant: async (_id: string, code: string) => (saved.push(code), saved.length === 1) } as unknown as VehicleStateService;
    const c = new VehiclesController(states, {} as never, {} as never);
    expect((await errorOf(c.setModel(VEHICLE, { modelCode: 'X' })))?.status).toBe(400);
    expect(await c.setModel(VEHICLE, { modelCode: 'Y L' })).toEqual({ modelCode: 'Y L' });
    expect((await errorOf(c.setModel(VEHICLE, { modelCode: 'Y' })))?.status).toBe(409);
    expect(saved).toEqual(['Y L', 'Y']);
  });

  it('maps invalid params to 400', async () => {
    const { controller: c } = controller([{ command: 'charge_limit', dispatched: false, accepted: false, reason: 'invalid_param_percent' }]);
    expect((await errorOf(c.command(VEHICLE, 'charge_limit', { params: { percent: 5 } })))?.status).toBe(400);
  });

  it('reports EXECUTED, REJECTED and NOT_SENT', async () => {
    const { controller: c } = controller([
      { command: 'lock', dispatched: true, accepted: true },
      { command: 'lock', dispatched: true, accepted: false, reason: 'user_present' },
      { command: 'lock', dispatched: false, accepted: false, reason: 'live_tesla_api_disabled' },
    ]);
    expect((await c.command(VEHICLE, 'lock', {})).status).toBe('EXECUTED');
    expect((await c.command(VEHICLE, 'lock', {})).status).toBe('REJECTED');
    expect((await c.command(VEHICLE, 'lock', {})).status).toBe('NOT_SENT');
  });

  it('wakes an asleep car only when the app asks for it', async () => {
    const asleep: TeslaCommandResult = { command: 'frunk', dispatched: true, accepted: false, reason: 'vehicle_asleep' };
    const quiet = controller([{ ...asleep }]);
    expect((await quiet.controller.command(VEHICLE, 'frunk', {})).status).toBe('REJECTED');
    expect(quiet.calls).toEqual(['send:frunk']);

    const woken = controller([{ ...asleep }]);
    const result = await woken.controller.command(VEHICLE, 'frunk', { wakeIfAsleep: true });
    expect(result).toMatchObject({ status: 'WAKING', retryAfterSec: 15 });
    expect(woken.calls).toEqual(['send:frunk', 'wake']);
  });
});
