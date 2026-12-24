import type { TeslaConfig } from '../tesla.config';

export interface TelemetryFieldConfig {
  interval_seconds: number;
  minimum_delta?: number;
}

export interface FleetTelemetryConfig {
  hostname: string;
  port: number;
  ca: string | null;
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

/**
 * Signal set from docs/02 §3.1, using field names that exist on
 * teslamotors/fleet-telemetry vehicle_data.proto. PedalPosition is intentionally absent.
 * ChargerPower / ChargerActualCurrent in the design doc are ACChargingPower and DCChargingPower.
 */
export const VOLTFLOW_TELEMETRY_FIELDS: Record<string, TelemetryFieldConfig> = {
  BatteryLevel: { interval_seconds: 30, minimum_delta: 0.5 },
  Soc: { interval_seconds: 30, minimum_delta: 0.5 },
  EstBatteryRange: { interval_seconds: 30, minimum_delta: 0.5 },
  IdealBatteryRange: { interval_seconds: 60, minimum_delta: 0.5 },
  RatedRange: { interval_seconds: 60, minimum_delta: 0.5 },
  ChargeState: { interval_seconds: 10 },
  DetailedChargeState: { interval_seconds: 10 },
  ACChargingPower: { interval_seconds: 10, minimum_delta: 0.1 },
  DCChargingPower: { interval_seconds: 10, minimum_delta: 0.1 },
  ChargerVoltage: { interval_seconds: 30, minimum_delta: 1 },
  // Read by the mapper for DC detection; without it `dcCharging` only sees power and energy.
  FastChargerPresent: { interval_seconds: 30 },
  ACChargingEnergyIn: { interval_seconds: 30, minimum_delta: 0.01 },
  DCChargingEnergyIn: { interval_seconds: 30, minimum_delta: 0.01 },
  ChargeLimitSoc: { interval_seconds: 60 },
  ChargePortDoorOpen: { interval_seconds: 10 },
  Location: { interval_seconds: 10 },
  VehicleSpeed: { interval_seconds: 10, minimum_delta: 1 },
  Gear: { interval_seconds: 1 },
  Odometer: { interval_seconds: 30, minimum_delta: 0.1 },
  InsideTemp: { interval_seconds: 60, minimum_delta: 0.5 },
  OutsideTemp: { interval_seconds: 60, minimum_delta: 0.5 },
  HvacPower: { interval_seconds: 60 },
  SeatHeaterLeft: { interval_seconds: 60 },
  DefrostMode: { interval_seconds: 60 },
  Locked: { interval_seconds: 1 },
  SentryMode: { interval_seconds: 1 },
  DoorState: { interval_seconds: 1 },
  ServiceMode: { interval_seconds: 1 },
  TpmsPressureFl: { interval_seconds: 60, minimum_delta: 0.1 },
  TpmsPressureFr: { interval_seconds: 60, minimum_delta: 0.1 },
  TpmsPressureRl: { interval_seconds: 60, minimum_delta: 0.1 },
  TpmsPressureRr: { interval_seconds: 60, minimum_delta: 0.1 },
};

/** The car is asked for its location only while the owner agrees to it. */
export function buildFleetTelemetryConfig(
  config: Pick<TeslaConfig, 'telemetryHost' | 'telemetryPort' | 'telemetryCaPem'>,
  locationAllowed: boolean,
): FleetTelemetryConfig {
  const { Location, ...fields } = VOLTFLOW_TELEMETRY_FIELDS;
  return {
    hostname: config.telemetryHost,
    port: config.telemetryPort,
    ca: config.telemetryCaPem,
    fields: locationAllowed ? { ...fields, Location } : fields,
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
