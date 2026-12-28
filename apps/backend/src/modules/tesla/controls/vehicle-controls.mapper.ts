/** What the control screen shows as it is in the car right now. Null means that the car did not say, or does not have it. */
export interface VehicleControls {
  car: {
    type: string | null;
    sunroof: boolean;
    homelink: { count: number; nearby: boolean };
    seatCooling: boolean | null;
    /** The car lets the app set seat and wheel heating. */
    remoteComfort: boolean | null;
    userPresent: boolean | null;
  };
  doors: {
    locked: boolean | null;
    open: boolean | null;
    frunkOpen: boolean | null;
    trunkOpen: boolean | null;
    windowsOpen: boolean | null;
    chargePortOpen: boolean | null;
    remoteStarted: boolean | null;
  };
  climate: {
    on: boolean | null;
    driverTemp: number | null;
    passengerTemp: number | null;
    defrost: boolean | null;
    keeper: 'off' | 'on' | 'dog' | 'camp' | null;
    bioweapon: boolean | null;
    overheat: 'off' | 'on' | 'fan' | null;
    overheatFan: boolean | null;
    /** 1 is 30 degrees, 2 is 35, 3 is 40. */
    overheatTemp: 1 | 2 | 3 | null;
    wheel: boolean | null;
    /** By the seat numbers of `seat_heater`. Seats without heating are left out. */
    heaters: Record<string, number>;
    /** By the seat numbers of `seat_cooler` and `seat_auto`, which start at 1. */
    coolers: Record<string, number>;
    auto: Record<string, boolean>;
  };
  charge: {
    state: string | null;
    limit: number | null;
    amps: number | null;
    ampsMax: number | null;
    schedules: ChargeScheduleView[];
    preconditions: PreconditionScheduleView[];
  };
  security: {
    sentry: boolean | null;
    valet: boolean | null;
    valetNeedsPin: boolean | null;
    speedLimit: { active: boolean; pinSet: boolean; mph: number | null; minMph: number; maxMph: number } | null;
    parental: { active: boolean; pinSet: boolean } | null;
  };
  software: { status: string; version: string | null; minutes: number | null; scheduledAt: string | null } | null;
  media: { playing: boolean; title: string | null; artist: string | null } | null;
  name: string | null;
}

interface Schedule {
  id: number;
  name: string | null;
  /** Bits from Sunday (1) to Saturday (64). */
  days: number;
  oneTime: boolean;
  enabled: boolean;
}
/** Minutes after midnight; null where the schedule has no such end. */
export interface ChargeScheduleView extends Schedule { start: number | null; end: number | null }
export interface PreconditionScheduleView extends Schedule { time: number }

type Block = Record<string, unknown>;

const SEATS: Record<string, string> = {
  0: 'seat_heater_left', 1: 'seat_heater_right', 2: 'seat_heater_rear_left', 3: 'seat_heater_rear_left_back', 4: 'seat_heater_rear_center',
  5: 'seat_heater_rear_right', 6: 'seat_heater_rear_right_back', 7: 'seat_heater_third_row_left', 8: 'seat_heater_third_row_right',
};
const KEEPERS = ['off', 'on', 'dog', 'camp'] as const;
const OVERHEAT_TEMPS = { low: 1, medium: 2, high: 3 } as const;
const NO_UPDATE = new Set(['', 'unknown']);

/** Reads Tesla's `vehicle_data`. Places in it (the schedules have them) are left out: nothing here needs them. */
export function mapVehicleControls(raw: string): VehicleControls | null {
  let data: Block;
  try {
    data = block(block(JSON.parse(raw)).response);
  } catch {
    return null;
  }
  if (Object.keys(data).length === 0) return null;
  const climate = block(data.climate_state), charge = block(data.charge_state), car = block(data.vehicle_state), config = block(data.vehicle_config);
  const speed = block(car.speed_limit_mode), update = block(car.software_update), media = block(car.media_info), parental = block(data.parental_controls_state);
  const heaters = Object.fromEntries(Object.entries(SEATS).flatMap(([seat, key]) => (num(climate[key]) === null ? [] : [[seat, num(climate[key])!]])));
  const seatCooling = bool(config.has_seat_cooling);
  return {
    car: {
      type: str(config.car_type),
      sunroof: (num(config.sun_roof_installed) ?? 0) > 0,
      homelink: { count: num(car.homelink_device_count) ?? 0, nearby: car.homelink_nearby === true },
      seatCooling,
      remoteComfort: bool(climate.remote_heater_control_enabled),
      userPresent: bool(car.is_user_present),
    },
    doors: {
      locked: bool(car.locked),
      open: anyOpen(car, ['df', 'dr', 'pf', 'pr']),
      frunkOpen: anyOpen(car, ['ft']),
      trunkOpen: anyOpen(car, ['rt']),
      windowsOpen: anyOpen(car, ['fd_window', 'fp_window', 'rd_window', 'rp_window']),
      chargePortOpen: bool(charge.charge_port_door_open),
      remoteStarted: bool(car.remote_start),
    },
    climate: {
      on: bool(climate.is_climate_on),
      driverTemp: num(climate.driver_temp_setting),
      passengerTemp: num(climate.passenger_temp_setting),
      defrost: num(climate.defrost_mode) === null ? null : num(climate.defrost_mode)! > 0,
      keeper: KEEPERS.find((mode) => mode === str(climate.climate_keeper_mode)?.toLowerCase()) ?? null,
      bioweapon: bool(climate.bioweapon_mode),
      overheat: overheat(climate.cabin_overheat_protection),
      overheatFan: bool(climate.supports_fan_only_cabin_overheat_protection),
      overheatTemp: OVERHEAT_TEMPS[str(climate.cop_activation_temperature)?.toLowerCase() as keyof typeof OVERHEAT_TEMPS] ?? null,
      wheel: bool(climate.steering_wheel_heater),
      heaters,
      coolers: seatCooling === false ? {} : pick({ 1: num(climate.seat_fan_front_left), 2: num(climate.seat_fan_front_right) }),
      auto: pick({ 1: bool(climate.auto_seat_climate_left), 2: bool(climate.auto_seat_climate_right) }),
    },
    charge: {
      state: str(charge.charging_state),
      limit: num(charge.charge_limit_soc),
      amps: num(charge.charge_current_request),
      ampsMax: num(charge.charge_current_request_max),
      schedules: list(block(data.charge_schedule_data).charge_schedules).map((entry) => ({
        ...schedule(entry),
        start: entry.start_enabled === true ? num(entry.start_time) : null,
        end: entry.end_enabled === true ? num(entry.end_time) : null,
      })).filter(saved),
      preconditions: list(block(data.preconditioning_schedule_data).precondition_schedules)
        .map((entry) => ({ ...schedule(entry), time: num(entry.precondition_time) ?? 0 })).filter(saved),
    },
    security: {
      sentry: bool(car.sentry_mode),
      valet: bool(car.valet_mode),
      valetNeedsPin: bool(car.valet_pin_needed),
      speedLimit: bool(speed.active) === null ? null : {
        active: speed.active === true,
        pinSet: speed.pin_code_set === true,
        mph: num(speed.current_limit_mph),
        minMph: num(speed.min_limit_mph) ?? 50,
        maxMph: num(speed.max_limit_mph) ?? 120,
      },
      parental: bool(parental.parental_controls_active) === null ? null : {
        active: parental.parental_controls_active === true,
        pinSet: parental.parental_controls_pin_set === true,
      },
    },
    software: NO_UPDATE.has(str(update.status) ?? '') ? null : {
      status: str(update.status)!,
      version: str(update.version)?.trim() || null,
      minutes: num(update.expected_duration_sec) === null ? null : Math.round(num(update.expected_duration_sec)! / 60),
      scheduledAt: num(update.scheduled_time_ms) ? new Date(num(update.scheduled_time_ms)!).toISOString() : null,
    },
    media: str(media.media_playback_status) === null ? null : {
      playing: str(media.media_playback_status) === 'Playing',
      title: str(media.now_playing_title) || null,
      artist: str(media.now_playing_artist) || null,
    },
    name: str(car.vehicle_name),
  };
}

function overheat(value: unknown): 'off' | 'on' | 'fan' | null {
  const text = str(value)?.toLowerCase();
  return text === 'off' || text === 'on' ? text : text === 'fanonly' ? 'fan' : null;
}

function schedule(entry: Block): Schedule {
  return { id: num(entry.id) ?? 0, name: str(entry.name) || null, days: num(entry.days_of_week) ?? 0, oneTime: entry.one_time === true, enabled: entry.enabled === true };
}
const saved = ({ id }: Schedule): boolean => id > 0;

function anyOpen(from: Block, keys: string[]): boolean | null {
  const values = keys.map((key) => num(from[key])).filter((value) => value !== null);
  return values.length === 0 ? null : values.some((value) => value !== 0);
}

function pick<T>(from: Record<string, T | null>): Record<string, T> {
  return Object.fromEntries(Object.entries(from).filter(([, value]) => value !== null)) as Record<string, T>;
}

const block = (value: unknown): Block => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Block) : {});
const list = (value: unknown): Block[] => (Array.isArray(value) ? value.map(block) : []);
const bool = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);
