import { randomBytes } from 'crypto';
import { describe, expect, it } from 'vitest';
import { parseRule } from '../src/modules/automation/automation-validation';
import { buildCommandBody, TESLA_COMMANDS, type TeslaCommandName } from '../src/modules/tesla/commands/tesla-command.catalog';
import { TeslaCommandService } from '../src/modules/tesla/commands/tesla-command.service';
import { mapVehicleControls } from '../src/modules/tesla/controls/vehicle-controls.mapper';
import { VehicleControlsService } from '../src/modules/tesla/controls/vehicle-controls.service';
import type { HttpRequest } from '../src/modules/tesla/http/http-transport';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import type { TeslaUsageService, UsageRefusal } from '../src/modules/tesla/usage/tesla-usage.service';
import { unmetered } from './tesla-usage.fixture';

const VIN = '5YJ3E1EA7KF000001';
const config = loadTeslaConfig({ NODE_ENV: 'test', TESLA_FLEET_API_ENABLED: 'true', TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('hex') });
const lookup = { findForDispatch: async () => ({ vehicleRef: VIN, accessToken: 'tok', expiresAt: new Date(), locationAllowed: false }) };

/**
 * What teslamotors/vehicle-command `pkg/proxy/command.go` (2026-12-10) knows, with the parameters it insists on.
 * It answers 400 to anything else, so the command would never reach the car.
 */
const PROXY: Record<string, Record<string, 'number' | 'boolean' | 'string'>> = {
  door_lock: {}, door_unlock: {}, actuate_trunk: { which_trunk: 'string' }, window_control: { command: 'string' },
  open_tonneau: {}, close_tonneau: {}, stop_tonneau: {}, flash_lights: {}, honk_horn: {}, trigger_homelink: { lat: 'number', lon: 'number' }, remote_start_drive: {},
  auto_conditioning_start: {}, auto_conditioning_stop: {}, set_temps: { driver_temp: 'number', passenger_temp: 'number' },
  set_preconditioning_max: { on: 'boolean' }, set_climate_keeper_mode: { climate_keeper_mode: 'number' },
  set_bioweapon_mode: { on: 'boolean', manual_override: 'boolean' }, set_cabin_overheat_protection: { on: 'boolean', fan_only: 'boolean' }, set_cop_temp: { cop_temp: 'number' },
  remote_seat_heater_request: { seat_position: 'number', level: 'number' }, remote_seat_cooler_request: { seat_position: 'number', seat_cooler_level: 'number' },
  remote_auto_seat_climate_request: { auto_seat_position: 'number', auto_climate_on: 'boolean' }, remote_steering_wheel_heater_request: { on: 'boolean' },
  set_charge_limit: { percent: 'number' }, charge_start: {}, charge_stop: {}, set_charging_amps: { charging_amps: 'number' }, charge_port_door_open: {}, charge_port_door_close: {},
  add_charge_schedule: { lat: 'number', lon: 'number', start_enabled: 'boolean', end_enabled: 'boolean', days_of_week: 'string', enabled: 'boolean' },
  remove_charge_schedule: { id: 'number' },
  add_precondition_schedule: { lat: 'number', lon: 'number', precondition_time: 'number', days_of_week: 'string', enabled: 'boolean' },
  remove_precondition_schedule: { id: 'number' }, set_low_power_mode: { enable: 'boolean' }, keep_accessory_power_mode: { enable: 'boolean' },
  set_sentry_mode: { on: 'boolean' }, set_valet_mode: { on: 'boolean' }, reset_valet_pin: {}, speed_limit_set_limit: { limit_mph: 'number' },
  speed_limit_activate: { pin: 'string' }, speed_limit_deactivate: { pin: 'string' }, speed_limit_clear_pin: { pin: 'string' },
  set_pin_to_drive: { on: 'boolean' }, clear_pin_to_drive_admin: {}, parental_controls_activate: { pin: 'string' }, parental_controls_deactivate: { pin: 'string' },
  parental_controls_enable_setting: { setting: 'string', enable: 'boolean' }, parental_controls_set_speed_limit: { limit_mph: 'number' }, parental_controls_clear_pin_admin: {},
  set_vehicle_name: { vehicle_name: 'string' }, media_toggle_playback: {}, media_next_track: {}, media_prev_track: {}, media_next_fav: {}, media_prev_fav: {},
  media_volume_up: {}, media_volume_down: {}, schedule_software_update: { offset_sec: 'number' }, cancel_software_update: {},
  navigation_request: {},
};

const SAMPLE: Record<string, unknown> = {
  lat: 37.3, lon: 127.06, driver_temp: 21, passenger_temp: 21, climate_keeper_mode: 2, on: true, fan_only: false, cop_temp: 1, seat_position: 1, level: 3,
  seat_cooler_level: 4, auto_seat_position: 1, auto_climate_on: true, percent: 80, charging_amps: 16, days_of_week: 'Mon,Tues', start_enabled: true, start_time: 0,
  end_enabled: false, precondition_time: 450, schedule_id: 1_780_000_000, enable: true, limit_mph: 68.4, pin: '1234', password: '1234', setting: 'Curfew',
  vehicle_name: '우리 차', offset_sec: 0,
};

describe('commands of the Tesla app', () => {
  it.each((Object.keys(TESLA_COMMANDS) as TeslaCommandName[]).filter((name) => !('direct' in TESLA_COMMANDS[name])))('%s is one the signing proxy takes, with all it needs', (name) => {
    const needs = PROXY[TESLA_COMMANDS[name].endpoint];
    expect(needs).toBeDefined();
    const built = buildCommandBody(name, SAMPLE);
    if (!built.ok) throw new Error(built.reason);
    for (const [key, type] of Object.entries(needs)) expect(typeof built.body[key]).toBe(type);
  });

  it('turns down values the car has no use for', () => {
    const refuse = (name: TeslaCommandName, params: Record<string, unknown>, key: string) =>
      expect(buildCommandBody(name, { ...SAMPLE, ...params })).toEqual({ ok: false, reason: `invalid_param_${key}` });
    refuse('valet_on', { password: '12345' }, 'password');
    refuse('speed_limit_on', { pin: 1234 }, 'pin');
    refuse('pin_to_drive_on', { password: undefined }, 'password');
    refuse('charge_schedule_add', { days_of_week: 'Mon,Noday' }, 'days_of_week');
    refuse('charge_schedule_add', { start_time: 1440 }, 'start_time');
    refuse('overheat_temp', { cop_temp: 0 }, 'cop_temp');
    refuse('vehicle_name', { vehicle_name: '  ' }, 'vehicle_name');
    refuse('parental_setting', { setting: 'Everything' }, 'setting');
    expect(buildCommandBody('valet_on')).toEqual({ ok: true, body: { on: true } });
    expect(buildCommandBody('charge_schedule_remove', { schedule_id: 7 })).toEqual({ ok: true, body: { id: 7 } });
  });

  it('sends a PIN to the car and shows it to nobody else', async () => {
    const calls: HttpRequest[] = [];
    const service = new TeslaCommandService(config, { request: async (input) => (calls.push(input), { status: 200, body: '{"response":{"result":true}}' }) }, lookup, unmetered);
    const result = await service.send('car', 'speed_limit_on', { pin: '4821' });
    expect(JSON.parse(calls[0].body!)).toEqual({ pin: '4821' });
    expect(JSON.stringify(result)).not.toContain('4821');
  });

  it('keeps automations from starting the car or lifting a restriction', () => {
    const rule = (command: string, params = {}) => () => parseRule({
      name: 'rule', trigger_type: 'SCHEDULE', trigger_config: { cron: '0 7 * * *' }, actions: [{ type: 'TESLA_COMMAND', command, params }],
    });
    for (const command of ['remote_start', 'valet_off', 'pin_to_drive_off', 'parental_pin_clear', 'software_install']) expect(rule(command, command === 'software_install' ? { offset_sec: 0 } : {})).toThrow();
    expect(rule('windows_close')).not.toThrow();
    expect(rule('seat_heater', { seat_position: 0, level: 2 })).not.toThrow();
  });
});

describe('reading how the car is set', () => {
  const answer = {
    response: {
      charge_state: { charging_state: 'Disconnected', charge_limit_soc: 80, charge_current_request: 16, charge_current_request_max: 32, charge_port_door_open: false },
      climate_state: {
        is_climate_on: true, driver_temp_setting: 21.5, passenger_temp_setting: 22, defrost_mode: 2, climate_keeper_mode: 'dog', cabin_overheat_protection: 'FanOnly',
        cop_activation_temperature: 'Medium', steering_wheel_heater: false, seat_heater_left: 3, seat_heater_right: 0, seat_heater_third_row_left: 1, seat_fan_front_left: 2,
        auto_seat_climate_left: true,
      },
      vehicle_state: {
        locked: true, df: 0, pf: 0, dr: 0, pr: 0, ft: 16, rt: 0, fd_window: 0, fp_window: 2, rd_window: 0, rp_window: 0, sentry_mode: false, valet_mode: false,
        speed_limit_mode: { active: false, pin_code_set: true, current_limit_mph: 75, min_limit_mph: 50, max_limit_mph: 120 },
        software_update: { status: 'available', version: '2026.44.3', expected_duration_sec: 1500 },
        homelink_device_count: 1, homelink_nearby: true, vehicle_name: '우리 차',
      },
      vehicle_config: { car_type: 'modely', has_seat_cooling: true, sun_roof_installed: null },
      charge_schedule_data: { charge_schedules: [{ id: 5, days_of_week: 62, start_enabled: true, start_time: 0, end_enabled: false, end_time: 360, enabled: true, latitude: 37.3123, longitude: 127.0612 }] },
      preconditioning_schedule_data: { precondition_schedules: [{ id: 6, days_of_week: 127, precondition_time: 450, enabled: false }] },
    },
  };
  const service = (status: number, body = JSON.stringify(answer), usage: TeslaUsageService = unmetered) => {
    const calls: HttpRequest[] = [];
    return { calls, service: new VehicleControlsService(config, { request: async (input) => (calls.push(input), { status, body }) }, lookup, usage) };
  };

  it('asks once, without the location, and passes no place on', async () => {
    const { calls, service: it } = service(200);
    const read = await it.read('car');
    if (!read.read) throw new Error(read.reason);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('GET');
    expect(calls[0].url).not.toContain('location');
    expect(JSON.stringify(read)).not.toContain('37.3123');
    expect(read.controls).toMatchObject({
      doors: { locked: true, open: false, frunkOpen: true, trunkOpen: false, windowsOpen: true, chargePortOpen: false },
      climate: { on: true, defrost: true, keeper: 'dog', overheat: 'fan', overheatTemp: 2, wheel: false, heaters: { 0: 3, 1: 0, 7: 1 }, coolers: { 1: 2 }, auto: { 1: true } },
      charge: { limit: 80, amps: 16, ampsMax: 32, schedules: [{ id: 5, days: 62, start: 0, end: null }], preconditions: [{ id: 6, time: 450, enabled: false }] },
      security: { sentry: false, speedLimit: { active: false, pinSet: true, mph: 75 } },
      software: { status: 'available', version: '2026.44.3', minutes: 25 },
      media: null,
    });
  });

  it('leaves a sleeping car asleep and says so', async () => {
    const { calls, service: it } = service(408, '');
    expect(await it.read('car')).toEqual({ read: false, reason: 'vehicle_asleep' });
    expect(calls).toHaveLength(1);
  });

  it('asks nothing once the plan or the month refuses', async () => {
    const refusing = { reserve: async (): Promise<UsageRefusal> => 'read_limit_reached' } as unknown as TeslaUsageService;
    const { calls, service: it } = service(200, undefined, refusing);
    expect(await it.read('car')).toEqual({ read: false, reason: 'read_limit_reached' });
    expect(calls).toHaveLength(0);
  });

  it('survives an answer with nothing in it', () => {
    expect(mapVehicleControls('{"response":null}')).toBeNull();
    expect(mapVehicleControls('<html>')).toBeNull();
    expect(mapVehicleControls('{"response":{"vehicle_state":{"locked":true}}}')).toMatchObject({ doors: { locked: true, open: null }, software: null, security: { speedLimit: null } });
  });
});
