import type { TeslaConfig } from '../tesla.config';

export interface TelemetryFieldConfig {
  interval_seconds: number;
  minimum_delta?: number;
}

export interface FleetTelemetryConfig {
  hostname: string;
  port: number;
  ca: string;
  fields: Record<string, TelemetryFieldConfig>;
  alert_types: string[];
}

/**
 * Audiences from Tesla's "Available Data" page: the vehicle only streams alerts
 * matching `alert_types`, and without the key no `alerts` record arrives at all.
 * `service-fix` is a call to action for technicians, not a "stop driving" signal,
 * so it does not raise the severity on its own.
 */
export const VOLTFLOW_ALERT_TYPES = ['customer', 'service', 'service-fix'];

/** FULL for a trial or paid plan, LIGHT once the month's signals are used up, OFF without a plan. */
export type TelemetryMode = 'FULL' | 'LIGHT' | 'OFF';

/** Sent only when they change, which is seldom. Alerts, sessions and automations depend on them. */
const EVENT_FIELDS: Record<string, TelemetryFieldConfig> = {
  ChargeState: { interval_seconds: 10 },
  DetailedChargeState: { interval_seconds: 10 },
  // Read by the mapper for DC detection; without it `dcCharging` only sees power and energy.
  FastChargerPresent: { interval_seconds: 30 },
  ChargeLimitSoc: { interval_seconds: 60 },
  ChargePortDoorOpen: { interval_seconds: 10 },
  Gear: { interval_seconds: 1 },
  Locked: { interval_seconds: 1 },
  SentryMode: { interval_seconds: 1 },
  DoorState: { interval_seconds: 1 },
  ServiceMode: { interval_seconds: 1 },
  // A drive closes two minutes after P, so its last reading has to arrive within that time.
  Odometer: { interval_seconds: 60, minimum_delta: 0.1 },
};

/**
 * Signal names exist on teslamotors/fleet-telemetry vehicle_data.proto. PedalPosition is intentionally absent.
 * Tesla bills every value sent, so nothing is asked for twice (Soc and RatedRange repeat BatteryLevel and
 * EstBatteryRange) and nothing that no screen or calculation reads.
 */
export const VOLTFLOW_TELEMETRY_FIELDS: Record<string, TelemetryFieldConfig> = {
  ...EVENT_FIELDS,
  BatteryLevel: { interval_seconds: 60, minimum_delta: 0.5 },
  EstBatteryRange: { interval_seconds: 60, minimum_delta: 1 },
  // Battery health compares it with the level over months, and the app shows it when EstBatteryRange is missing.
  IdealBatteryRange: { interval_seconds: 300, minimum_delta: 1 },
  ACChargingPower: { interval_seconds: 60, minimum_delta: 0.5 },
  DCChargingPower: { interval_seconds: 30, minimum_delta: 1 },
  ACChargingEnergyIn: { interval_seconds: 60, minimum_delta: 0.05 },
  // A fast charger adds kilowatt-hours within seconds, and the last reading is the billed total.
  DCChargingEnergyIn: { interval_seconds: 15, minimum_delta: 0.05 },
  Location: { interval_seconds: 10, minimum_delta: 10 },
  VehicleSpeed: { interval_seconds: 30, minimum_delta: 1 },
  InsideTemp: { interval_seconds: 300, minimum_delta: 1 },
  OutsideTemp: { interval_seconds: 300, minimum_delta: 1 },
  TpmsPressureFl: { interval_seconds: 600, minimum_delta: 0.1 },
  TpmsPressureFr: { interval_seconds: 600, minimum_delta: 0.1 },
  TpmsPressureRl: { interval_seconds: 600, minimum_delta: 0.1 },
  TpmsPressureRr: { interval_seconds: 600, minimum_delta: 0.1 },
};

/** Keeps drives, charges and alerts going at about a third of the signals. */
export const LIGHT_TELEMETRY_FIELDS: Record<string, TelemetryFieldConfig> = {
  ...EVENT_FIELDS,
  BatteryLevel: { interval_seconds: 300, minimum_delta: 0.5 },
  EstBatteryRange: { interval_seconds: 300, minimum_delta: 1 },
  // Some cars never send EstBatteryRange; the app then shows this one.
  IdealBatteryRange: { interval_seconds: 300, minimum_delta: 1 },
  ACChargingEnergyIn: { interval_seconds: 300, minimum_delta: 0.05 },
  DCChargingEnergyIn: { interval_seconds: 30, minimum_delta: 0.05 },
  Location: { interval_seconds: 60, minimum_delta: 50 },
};

/** Sent when the owner sets or changes the destination. For 보험료 지킴이 only. */
const DESTINATION_FIELDS: Record<string, TelemetryFieldConfig> = {
  DestinationLocation: { interval_seconds: 5 },
  DestinationName: { interval_seconds: 5 },
};

/** The car is asked for its location only while the owner agrees to it, and for its destination only when that is used too. */
export function buildFleetTelemetryConfig(
  config: Pick<TeslaConfig, 'telemetryHost' | 'telemetryPort' | 'telemetryCaPem'>,
  locationAllowed: boolean,
  mode: Exclude<TelemetryMode, 'OFF'> = 'FULL',
  destinationWanted = false,
): FleetTelemetryConfig {
  const { Location, ...fields } = mode === 'LIGHT' ? LIGHT_TELEMETRY_FIELDS : VOLTFLOW_TELEMETRY_FIELDS;
  return {
    hostname: config.telemetryHost,
    port: config.telemetryPort,
    ca: config.telemetryCaPem,
    fields: locationAllowed ? { ...fields, Location, ...(destinationWanted && DESTINATION_FIELDS) } : fields,
    alert_types: [...VOLTFLOW_ALERT_TYPES],
  };
}

export function fleetTelemetryConfigView(config: FleetTelemetryConfig): {
  hostname: string;
  port: number;
  caIncluded: boolean;
  fields: string[];
  alertTypes: string[];
} {
  return {
    hostname: config.hostname,
    port: config.port,
    caIncluded: Boolean(config.ca),
    fields: Object.keys(config.fields),
    alertTypes: [...config.alert_types],
  };
}
