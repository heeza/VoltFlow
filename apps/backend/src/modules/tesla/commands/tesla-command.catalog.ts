/**
 * VoltFlow command name → Tesla Fleet API vehicle command. Only these can be sent;
 * every caller (cloud fallback, automations, temp keys, nav bridge) goes through
 * this list so a new entry point cannot reach an arbitrary Tesla endpoint.
 */
export const TESLA_COMMANDS = {
  lock: { endpoint: 'door_lock' },
  unlock: { endpoint: 'door_unlock' },
  trunk: { endpoint: 'actuate_trunk', fixed: { which_trunk: 'rear' } },
  frunk: { endpoint: 'actuate_trunk', fixed: { which_trunk: 'front' } },
  climate_on: { endpoint: 'auto_conditioning_start' },
  climate_off: { endpoint: 'auto_conditioning_stop' },
  set_temps: { endpoint: 'set_temps', params: ['driver_temp', 'passenger_temp'] },
  charge_limit: { endpoint: 'set_charge_limit', params: ['percent'] },
  charge_start: { endpoint: 'charge_start' },
  charge_stop: { endpoint: 'charge_stop' },
  charge_port_open: { endpoint: 'charge_port_door_open' },
  charge_port_close: { endpoint: 'charge_port_door_close' },
  flash_lights: { endpoint: 'flash_lights' },
  honk: { endpoint: 'honk_horn' },
  sentry_on: { endpoint: 'set_sentry_mode', fixed: { on: true } },
  sentry_off: { endpoint: 'set_sentry_mode', fixed: { on: false } },
  seat_heater: { endpoint: 'remote_seat_heater_request', params: ['heater', 'level'] },
  steering_wheel_heater: { endpoint: 'remote_steering_wheel_heater_request', params: ['on'] },
  navigate_gps: { endpoint: 'navigation_gps_request', params: ['lat', 'lon', 'order'] },
} as const satisfies Record<string, { endpoint: string; fixed?: Record<string, unknown>; params?: readonly string[] }>;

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
    const checked = validateParam(name, key, value);
    if (!checked.ok) return checked;
    if (checked.value !== undefined) body[key] = checked.value;
  }
  return { ok: true, body };
}

type ParamCheck = { ok: true; value: unknown } | { ok: false; reason: string };

function validateParam(name: TeslaCommandName, key: string, value: unknown): ParamCheck {
  const invalid = { ok: false as const, reason: `invalid_param_${key}` };
  switch (key) {
    case 'percent':
      return isIntIn(value, 50, 100) ? { ok: true, value } : invalid;
    case 'driver_temp':
    case 'passenger_temp':
      return isNumberIn(value, 15, 28) ? { ok: true, value } : invalid;
    case 'heater':
      return isIntIn(value, 0, 5) ? { ok: true, value } : invalid;
    case 'level':
      return isIntIn(value, 0, 3) ? { ok: true, value } : invalid;
    case 'on':
      return typeof value === 'boolean' ? { ok: true, value } : invalid;
    case 'lat':
      return isNumberIn(value, -90, 90) ? { ok: true, value } : invalid;
    case 'lon':
      return isNumberIn(value, -180, 180) ? { ok: true, value } : invalid;
    case 'order':
      if (value === undefined) return { ok: true, value: name === 'navigate_gps' ? 1 : undefined };
      return isIntIn(value, 0, 10) ? { ok: true, value } : invalid;
    default:
      return invalid;
  }
}

function isNumberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isIntIn(value: unknown, min: number, max: number): value is number {
  return isNumberIn(value, min, max) && Number.isInteger(value);
}
