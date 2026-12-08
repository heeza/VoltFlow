import { decodeTelemetryRecord, readTimestamp, readVehicleRef } from './telemetry-record.mapper';

export type AlertAudience = 'Unknown' | 'Customer' | 'Service' | 'ServiceFix';

export interface ParsedVehicleAlert {
  name: string;
  audiences: AlertAudience[];
  startedAt: string;
  /** null while the alert is still active on the vehicle. */
  endedAt: string | null;
}

/** One `alert_events` row. `dedupeKey` keeps a re-sent alert on a single row. */
export interface AlertEventInput {
  alertType: string;
  severity: string;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  dedupeKey: string;
}

export type AlertsParseResult =
  | { ok: true; vehicleRef: string; createdAt: string | null; alerts: ParsedVehicleAlert[]; skipped: number }
  | { ok: false; reason: 'invalid_payload' | 'vehicle_ref_missing' };

/** `alert_events.alert_type` for a code that arrived on a Tesla `alerts` record. */
export const VEHICLE_ALERT_TYPE = 'VEHICLE_ALERT_CODE';

/**
 * Every vehicle alert starts at WARNING. A name-specific severity and a Korean
 * action guide need `vehicle_alert_dictionary` (docs/04 §2.5.3), which does not
 * exist yet; guessing from the audience would over- or under-alarm the driver.
 */
export const VEHICLE_ALERT_SEVERITY = 'WARNING';

const MAX_ALERT_NAME_LENGTH = 128;

const AUDIENCE_BY_NAME: Record<string, AlertAudience> = {
  unknown: 'Unknown',
  customer: 'Customer',
  service: 'Service',
  servicefix: 'ServiceFix',
  'service-fix': 'ServiceFix',
  service_fix: 'ServiceFix',
};

const AUDIENCE_BY_NUMBER: Record<number, AlertAudience> = {
  0: 'Unknown',
  1: 'Customer',
  2: 'Service',
  3: 'ServiceFix',
};

/**
 * Parses a fleet-telemetry `alerts` record. The server publishes protojson with
 * `EmitUnpopulated`, so an active alert carries `"endedAt": null` and an empty
 * audience list is `[]`. Both camelCase and snake_case keys are accepted.
 */
export function parseFleetAlertsPayload(payload: string): AlertsParseResult {
  const record = decodeTelemetryRecord(payload);
  if (!record) return { ok: false, reason: 'invalid_payload' };
  if (!Array.isArray(record.alerts)) return { ok: false, reason: 'invalid_payload' };

  const vehicleRef = readVehicleRef(record);
  if (!vehicleRef) return { ok: false, reason: 'vehicle_ref_missing' };

  const alerts: ParsedVehicleAlert[] = [];
  let skipped = 0;
  for (const item of record.alerts) {
    const alert = readAlert(item);
    if (!alert) {
      skipped += 1;
      continue;
    }
    alerts.push(alert);
  }
  return {
    ok: true,
    vehicleRef,
    createdAt: readTimestamp(record.createdAt ?? record.created_at),
    alerts,
    skipped,
  };
}

export function alertDedupeKey(alert: Pick<ParsedVehicleAlert, 'name' | 'startedAt'>): string {
  return `${alert.name}|${alert.startedAt}`;
}

export function toAlertEvent(alert: ParsedVehicleAlert): AlertEventInput {
  const dedupeKey = alertDedupeKey(alert);
  return {
    alertType: VEHICLE_ALERT_TYPE,
    severity: VEHICLE_ALERT_SEVERITY,
    title: alert.name,
    body: alert.endedAt ? `차량 알림 코드 해제: ${alert.name}` : `차량 알림 코드 수신: ${alert.name}`,
    metadata: {
      source: 'fleet_telemetry_alerts',
      alert_name: alert.name,
      audiences: alert.audiences,
      started_at: alert.startedAt,
      ended_at: alert.endedAt,
      dedupe_key: dedupeKey,
    },
    createdAt: alert.startedAt,
    dedupeKey,
  };
}

function readAlert(value: unknown): ParsedVehicleAlert | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  if (!name || name.length > MAX_ALERT_NAME_LENGTH) return null;
  const startedAt = readTimestamp(record.startedAt ?? record.started_at);
  if (!startedAt) return null;
  return {
    name,
    audiences: readAudiences(record.audiences),
    startedAt,
    endedAt: readTimestamp(record.endedAt ?? record.ended_at),
  };
}

function readAudiences(value: unknown): AlertAudience[] {
  if (!Array.isArray(value)) return [];
  const audiences = new Set<AlertAudience>();
  for (const item of value) {
    const audience =
      typeof item === 'number'
        ? AUDIENCE_BY_NUMBER[item]
        : typeof item === 'string'
          ? AUDIENCE_BY_NAME[item.trim().toLowerCase()]
          : undefined;
    if (audience) audiences.add(audience);
  }
  return [...audiences];
}
