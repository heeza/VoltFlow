/**
 * VoltFlow command name → Tesla Fleet API vehicle command. Only these can be sent;
 * every caller (cloud fallback, automations, temp keys, nav bridge) goes through
 * this list so a new entry point cannot reach an arbitrary Tesla endpoint.
 */
export const TESLA_COMMANDS = {
  // Doors, trunks and windows
  lock: { endpoint: 'door_lock' },
  unlock: { endpoint: 'door_unlock' },
  trunk: { endpoint: 'actuate_trunk', fixed: { which_trunk: 'rear' } },
  frunk: { endpoint: 'actuate_trunk', fixed: { which_trunk: 'front' } },
  windows_vent: { endpoint: 'window_control', fixed: { command: 'vent' } },
  windows_close: { endpoint: 'window_control', fixed: { command: 'close' } },
  // Old Model S only. The signing proxy does not know it and those cars take unsigned commands.
  sunroof_vent: { endpoint: 'sun_roof_control', fixed: { state: 'vent' }, direct: true },
  sunroof_close: { endpoint: 'sun_roof_control', fixed: { state: 'close' }, direct: true },
  tonneau_open: { endpoint: 'open_tonneau' },
  tonneau_close: { endpoint: 'close_tonneau' },
  tonneau_stop: { endpoint: 'stop_tonneau' },
  flash_lights: { endpoint: 'flash_lights' },
  honk: { endpoint: 'honk_horn' },
  homelink: { endpoint: 'trigger_homelink', params: ['lat', 'lon'] },
  remote_start: { endpoint: 'remote_start_drive' },
  // Climate
  climate_on: { endpoint: 'auto_conditioning_start' },
  climate_off: { endpoint: 'auto_conditioning_stop' },
  set_temps: { endpoint: 'set_temps', params: ['driver_temp', 'passenger_temp'] },
  defrost_on: { endpoint: 'set_preconditioning_max', fixed: { on: true, manual_override: true } },
  defrost_off: { endpoint: 'set_preconditioning_max', fixed: { on: false, manual_override: false } },
  climate_keeper: { endpoint: 'set_climate_keeper_mode', fixed: { manual_override: true }, params: ['climate_keeper_mode'] },
  bioweapon: { endpoint: 'set_bioweapon_mode', fixed: { manual_override: true }, params: ['on'] },
  overheat_protection: { endpoint: 'set_cabin_overheat_protection', params: ['on', 'fan_only'] },
  overheat_temp: { endpoint: 'set_cop_temp', params: ['cop_temp'] },
  seat_heater: { endpoint: 'remote_seat_heater_request', params: ['seat_position', 'level'] },
  seat_cooler: { endpoint: 'remote_seat_cooler_request', params: ['seat_position', 'seat_cooler_level'] },
  seat_auto: { endpoint: 'remote_auto_seat_climate_request', params: ['auto_seat_position', 'auto_climate_on'] },
  steering_wheel_heater: { endpoint: 'remote_steering_wheel_heater_request', params: ['on'] },
  // Charging
  charge_limit: { endpoint: 'set_charge_limit', params: ['percent'] },
  charge_start: { endpoint: 'charge_start' },
  charge_stop: { endpoint: 'charge_stop' },
  charge_amps: { endpoint: 'set_charging_amps', params: ['charging_amps'] },
  charge_port_open: { endpoint: 'charge_port_door_open' },
  charge_port_close: { endpoint: 'charge_port_door_close' },
  charge_schedule_add: {
    endpoint: 'add_charge_schedule', fixed: { enabled: true },
    params: ['id', 'lat', 'lon', 'days_of_week', 'one_time', 'start_enabled', 'start_time', 'end_enabled', 'end_time'],
  },
  charge_schedule_remove: { endpoint: 'remove_charge_schedule', params: ['schedule_id'] },
  precondition_schedule_add: {
    endpoint: 'add_precondition_schedule', fixed: { enabled: true },
    params: ['id', 'lat', 'lon', 'days_of_week', 'one_time', 'precondition_time'],
  },
  precondition_schedule_remove: { endpoint: 'remove_precondition_schedule', params: ['schedule_id'] },
  low_power: { endpoint: 'set_low_power_mode', params: ['enable'] },
  accessory_power: { endpoint: 'keep_accessory_power_mode', params: ['enable'] },
  // Security and drivers
  sentry_on: { endpoint: 'set_sentry_mode', fixed: { on: true } },
  sentry_off: { endpoint: 'set_sentry_mode', fixed: { on: false } },
  valet_on: { endpoint: 'set_valet_mode', fixed: { on: true }, params: ['password'] },
  valet_off: { endpoint: 'set_valet_mode', fixed: { on: false } },
  valet_pin_reset: { endpoint: 'reset_valet_pin' },
  speed_limit_set: { endpoint: 'speed_limit_set_limit', params: ['limit_mph'] },
  speed_limit_on: { endpoint: 'speed_limit_activate', params: ['pin'] },
  speed_limit_off: { endpoint: 'speed_limit_deactivate', params: ['pin'] },
  speed_limit_pin_clear: { endpoint: 'speed_limit_clear_pin', params: ['pin'] },
  pin_to_drive_on: { endpoint: 'set_pin_to_drive', fixed: { on: true }, params: ['password'] },
  pin_to_drive_off: { endpoint: 'clear_pin_to_drive_admin' },
  parental_on: { endpoint: 'parental_controls_activate', params: ['pin'] },
  parental_off: { endpoint: 'parental_controls_deactivate', params: ['pin'] },
  parental_setting: { endpoint: 'parental_controls_enable_setting', params: ['setting', 'enable'] },
  parental_speed: { endpoint: 'parental_controls_set_speed_limit', params: ['limit_mph'] },
  parental_pin_clear: { endpoint: 'parental_controls_clear_pin_admin' },
  vehicle_name: { endpoint: 'set_vehicle_name', params: ['vehicle_name'] },
  // Media
  media_toggle: { endpoint: 'media_toggle_playback' },
  media_next: { endpoint: 'media_next_track' },
  media_previous: { endpoint: 'media_prev_track' },
  media_next_favorite: { endpoint: 'media_next_fav' },
  media_previous_favorite: { endpoint: 'media_prev_fav' },
  volume_up: { endpoint: 'media_volume_up' },
  volume_down: { endpoint: 'media_volume_down' },
  // Software and navigation
  software_install: { endpoint: 'schedule_software_update', params: ['offset_sec'] },
  software_cancel: { endpoint: 'cancel_software_update' },
  // The signing proxy refuses navigation_gps_request, and hands navigation_request on to Tesla.
  navigate_gps: { endpoint: 'navigation_request', params: ['lat', 'lon'] },
} as const satisfies Record<string, { endpoint: string; fixed?: Record<string, unknown>; params?: readonly string[]; direct?: true }>;

/** Only for someone who is asking right now. A rule must not start the car, lift a restriction or change what is saved in it. */
const NEVER_AUTOMATIC: ReadonlySet<TeslaCommandName> = new Set<TeslaCommandName>([
  'remote_start', 'homelink', 'windows_vent', 'sunroof_vent', 'tonneau_open',
  'charge_schedule_add', 'charge_schedule_remove', 'precondition_schedule_add', 'precondition_schedule_remove',
  'valet_on', 'valet_off', 'valet_pin_reset', 'speed_limit_set', 'speed_limit_on', 'speed_limit_off', 'speed_limit_pin_clear',
  'pin_to_drive_on', 'pin_to_drive_off', 'parental_on', 'parental_off', 'parental_setting', 'parental_speed', 'parental_pin_clear',
  'vehicle_name', 'software_install', 'software_cancel',
]);

export function mayAutomate(name: TeslaCommandName): boolean {
  return !NEVER_AUTOMATIC.has(name);
}

export type TeslaCommandName = keyof typeof TESLA_COMMANDS;

export function isTeslaCommandName(value: string): value is TeslaCommandName {
  return Object.prototype.hasOwnProperty.call(TESLA_COMMANDS, value);
}

export type CommandParamsResult = { ok: true; body: Record<string, unknown> } | { ok: false; reason: string };

/** Validate caller params for one command and build the Tesla request body. Unknown keys are dropped. */
export function buildCommandBody(name: TeslaCommandName, params: Record<string, unknown> = {}): CommandParamsResult {
  const spec = TESLA_COMMANDS[name] as { fixed?: Record<string, unknown>; params?: readonly string[] };
  const body: Record<string, unknown> = { ...(spec.fixed ?? {}) };
  for (const key of spec.params ?? []) {
    const value = params[key];
    if (value === undefined && OPTIONAL.has(`${name}.${key}`)) continue;
    if (!CHECKS[key]?.(value)) return { ok: false, reason: `invalid_param_${key}` };
    body[key === 'schedule_id' ? 'id' : key] = value;
  }
  return { ok: true, body: name === 'navigate_gps' ? shareBody(body.lat as number, body.lon as number) : body };
}

/** The prepared request without PINs, for logs and answers. */
export function withoutSecrets(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).map(([key, value]) => [key, key === 'pin' || key === 'password' ? '****' : value]));
}

/** Tesla takes a place the way a phone shares it. */
function shareBody(lat: number, lon: number): Record<string, unknown> {
  return { type: 'share_ext_content_raw', locale: 'ko-KR', timestamp_ms: String(Date.now()), value: { 'android.intent.extra.TEXT': `${lat},${lon}` } };
}

const OPTIONAL: ReadonlySet<string> = new Set([
  // The car remembers its valet PIN.
  'valet_on.password',
  'charge_schedule_add.id', 'charge_schedule_add.one_time', 'charge_schedule_add.start_time', 'charge_schedule_add.end_time',
  'precondition_schedule_add.id', 'precondition_schedule_add.one_time',
]);

const DAYS = ['MON', 'TUES', 'WED', 'THURS', 'FRI', 'SAT', 'SUN', 'ALL', 'WEEKDAYS'];
const PARENTAL_SETTINGS = ['SpeedLimit', 'Acceleration', 'SafetyFeatures', 'Curfew', 'BrowserBlocked', 'TheaterBlocked', 'ArcadeBlocked'];

const isBoolean = (value: unknown): boolean => typeof value === 'boolean';
const isPin = (value: unknown): boolean => typeof value === 'string' && /^\d{4}$/.test(value);
const numberIn = (min: number, max: number) => (value: unknown): boolean =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integerIn = (min: number, max: number) => (value: unknown): boolean => numberIn(min, max)(value) && Number.isInteger(value);

const CHECKS: Record<string, (value: unknown) => boolean> = {
  percent: integerIn(50, 100),
  driver_temp: numberIn(15, 28),
  passenger_temp: numberIn(15, 28),
  // 0 and 1 are the front seats, 2 to 6 the second row, 7 and 8 the third.
  seat_position: integerIn(0, 8),
  level: integerIn(0, 3),
  // 1 is off, 4 is high.
  seat_cooler_level: integerIn(1, 4),
  auto_seat_position: integerIn(1, 2),
  auto_climate_on: isBoolean,
  on: isBoolean,
  fan_only: isBoolean,
  enable: isBoolean,
  // Off, on, dog, camp.
  climate_keeper_mode: integerIn(0, 3),
  // The proxy passes the number on as the car's own: 1 is 30 degrees, 2 is 35, 3 is 40. Tesla's page counts from 0.
  cop_temp: integerIn(1, 3),
  charging_amps: integerIn(1, 80),
  lat: numberIn(-90, 90),
  lon: numberIn(-180, 180),
  id: integerIn(1, Number.MAX_SAFE_INTEGER),
  schedule_id: integerIn(1, Number.MAX_SAFE_INTEGER),
  days_of_week: (value) => typeof value === 'string' && value.split(',').every((day) => DAYS.includes(day.toUpperCase())),
  one_time: isBoolean,
  start_enabled: isBoolean,
  end_enabled: isBoolean,
  // Minutes after midnight.
  start_time: integerIn(0, 1439),
  end_time: integerIn(0, 1439),
  precondition_time: integerIn(0, 1439),
  pin: isPin,
  password: isPin,
  limit_mph: numberIn(50, 120),
  setting: (value) => typeof value === 'string' && PARENTAL_SETTINGS.includes(value),
  vehicle_name: (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 32 && !/[\p{Cc}]/u.test(value),
  offset_sec: integerIn(0, 86_400),
};
