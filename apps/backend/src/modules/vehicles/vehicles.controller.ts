import { Body, Controller, Get, Header, HttpCode, HttpException, Param, Post, Put, Sse, UseInterceptors, type MessageEvent } from '@nestjs/common';
import { distinctUntilChanged, from, interval, map, startWith, switchMap, type Observable } from 'rxjs';
import { CurrentUserId } from '../auth/current-user.decorator';
import { LocationViewInterceptor } from '../location-consent/location-view.interceptor';
import { isTeslaCommandName } from '../tesla/commands/tesla-command.catalog';
import { TeslaCommandService } from '../tesla/commands/tesla-command.service';
import { VehicleControlsService } from '../tesla/controls/vehicle-controls.service';
import { TeslaVehicleSyncService } from '../tesla/vehicles/tesla-vehicle-sync.service';
import { isUsageRefusal } from '../tesla/usage/tesla-usage.service';
import { VehicleStateService } from './vehicle-state.service';

/** shortcut: the live stream polls the Redis/DB snapshot every 2 s; switch to Redis pub/sub when the fleet grows. */
const LIVE_POLL_MS = 2_000;

interface CommandBody {
  params?: unknown;
  wakeIfAsleep?: unknown;
}

@Controller('vehicles')
export class VehiclesController {
  constructor(
    private readonly states: VehicleStateService,
    private readonly commands: TeslaCommandService,
    private readonly sync: TeslaVehicleSyncService,
    private readonly controls: VehicleControlsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUserId() userId: string) {
    return this.states.listForUser(userId);
  }

  @Post('sync')
  @HttpCode(200)
  async syncFromTesla(@CurrentUserId() userId: string) {
    return { results: await this.sync.syncUser(userId) };
  }

  @Put(':vehicleId/model')
  async setModel(@Param('vehicleId') vehicleId: string, @Body() body: { modelCode?: unknown }) {
    const modelCode = body?.modelCode;
    if (modelCode !== 'Y' && modelCode !== 'Y L') throw new HttpException({ error: 'invalid_model_code' }, 400);
    if (!(await this.states.setModelYVariant(vehicleId, modelCode))) throw new HttpException({ error: 'not_a_model_y' }, 409);
    return { modelCode };
  }

  /** Sleep Guard: answers from the telemetry cache or database and never wakes the car. */
  @UseInterceptors(LocationViewInterceptor)
  @Get(':vehicleId/state')
  @Header('Cache-Control', 'no-store')
  async state(@Param('vehicleId') vehicleId: string) {
    const view = await this.states.stateOf(vehicleId);
    if (!view) throw new HttpException({ error: 'vehicle_not_found' }, 404);
    return view;
  }

  /** How everything the owner can control is set, asked from the car itself. It never wakes the car. */
  @Get(':vehicleId/controls')
  @Header('Cache-Control', 'no-store')
  readControls(@Param('vehicleId') vehicleId: string) {
    return this.controls.read(vehicleId);
  }

  /** Server-sent events: the app keeps it open while in the foreground (docs/04 `live`). */
  @UseInterceptors(LocationViewInterceptor)
  @Sse(':vehicleId/live')
  live(@Param('vehicleId') vehicleId: string): Observable<MessageEvent> {
    return interval(LIVE_POLL_MS).pipe(
      startWith(0),
      switchMap(() => from(this.states.stateOf(vehicleId))),
      map((view) => JSON.stringify(view)),
      distinctUntilChanged(),
      map((data) => ({ type: 'state', data })),
    );
  }

  /**
   * Cloud fallback for BLE. Waking costs battery, so it happens only when the app
   * asks (`wakeIfAsleep`): the car is woken and the app retries after `retryAfterSec`.
   */
  @Post(':vehicleId/commands/:command')
  @HttpCode(200)
  async command(@Param('vehicleId') vehicleId: string, @Param('command') command: string, @Body() body: CommandBody) {
    if (!isTeslaCommandName(command)) throw new HttpException({ error: 'unknown_command' }, 400);
    const params = isPlainObject(body?.params) ? body.params : {};
    const result = await this.commands.send(vehicleId, command, params);
    if (result.reason?.startsWith('invalid_param_')) throw new HttpException({ error: result.reason }, 400);
    if (result.reason === 'vehicle_asleep' && body?.wakeIfAsleep === true) {
      const wake = await this.commands.wakeUp(vehicleId);
      if (isUsageRefusal(wake.reason)) return { ...result, transport: 'CLOUD_PROXY', status: 'NOT_SENT', reason: wake.reason };
      return { ...result, transport: 'CLOUD_PROXY', status: wake.accepted ? 'WAKING' : 'FAILED', retryAfterSec: 15, wake };
    }
    return { ...result, transport: 'CLOUD_PROXY', status: commandStatus(result) };
  }
}

function commandStatus(result: { dispatched: boolean; accepted: boolean }): 'EXECUTED' | 'REJECTED' | 'NOT_SENT' {
  if (!result.dispatched) return 'NOT_SENT';
  return result.accepted ? 'EXECUTED' : 'REJECTED';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
