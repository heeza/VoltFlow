import { DICTIONARY_JOIN } from '../alerts/alert-inbox-sql';

const DAY = (column: string) => `to_char(${column}, 'YYYY-MM-DD')`;
const KOREAN_DAY = (column: string) => DAY(`${column} AT TIME ZONE 'Asia/Seoul'`);

/** The odometer comes from the drives: every drive stores it, and a parked car's does not move. */
export const CAR_FACTS_SQL = `
SELECT split_part(v.vin, '#', 1) AS vin, v.model_code, ${DAY('v.delivered_on')} AS delivered_on,
       COALESCE(latest.km, sample.km) AS odometer_km,
       ${KOREAN_DAY('recent.started_at')} AS recent_on, recent.km AS recent_km,
       ${KOREAN_DAY('passed.started_at')} AS passed_on
FROM vehicles v
LEFT JOIN LATERAL (
  SELECT COALESCE(end_odometer_km, start_odometer_km) AS km FROM drives
  WHERE vehicle_id = v.id AND COALESCE(end_odometer_km, start_odometer_km) IS NOT NULL ORDER BY started_at DESC LIMIT 1
) latest ON TRUE
LEFT JOIN LATERAL (
  SELECT odometer_km AS km FROM telemetry_samples
  WHERE latest.km IS NULL AND vehicle_id = v.id AND odometer_km IS NOT NULL AND ts > now() - INTERVAL '30 days'
  ORDER BY ts DESC LIMIT 1
) sample ON TRUE
LEFT JOIN LATERAL (
  SELECT started_at, start_odometer_km AS km FROM drives
  WHERE vehicle_id = v.id AND start_odometer_km IS NOT NULL AND started_at > now() - INTERVAL '90 days'
  ORDER BY started_at LIMIT 1
) recent ON TRUE
LEFT JOIN LATERAL (
  SELECT started_at FROM drives WHERE vehicle_id = v.id AND end_odometer_km >= 20000 AND start_odometer_km < 20000
  ORDER BY started_at LIMIT 1
) passed ON TRUE
WHERE v.id = $1`;

export const SET_DELIVERED_SQL = 'UPDATE vehicles SET delivered_on = $2 WHERE id = $1';

/** What the car reported about its own parts (vehicle_alert_dictionary.car_fault), with the odometer of the drive before it. */
export const SIGNS_SQL = `
SELECT d.alert_name AS code, d.title_ko AS title,
       to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at, drive.km AS "odometerKm"
FROM alert_events e
${DICTIONARY_JOIN.replace('SELECT w.severity,', 'SELECT w.alert_name, w.car_fault, w.severity,')}
LEFT JOIN LATERAL (
  SELECT COALESCE(CASE WHEN ended_at <= e.created_at THEN end_odometer_km END, start_odometer_km) AS km FROM drives
  WHERE vehicle_id = e.vehicle_id AND started_at <= e.created_at ORDER BY started_at DESC LIMIT 1
) drive ON TRUE
WHERE e.vehicle_id = $1 AND e.alert_type = 'VEHICLE_ALERT_CODE' AND d.car_fault AND e.created_at > now() - INTERVAL '2 years'
ORDER BY e.created_at DESC, e.id LIMIT 2000`;

export const LIST_FAULTS_SQL = `
SELECT id, title, alert_code AS "alertCode", serious, ${DAY('started_on')} AS "startedOn",
       ${DAY('notified_on')} AS "notifiedOn", closed, repairs
FROM vehicle_faults WHERE vehicle_id = $1 ORDER BY closed, created_at DESC, id`;

export const CREATE_FAULT_SQL = `
INSERT INTO vehicle_faults (vehicle_id, title, alert_code, serious, started_on, notified_on, closed, repairs)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING id`;

export const UPDATE_FAULT_SQL = `
UPDATE vehicle_faults SET title = $2, alert_code = $3, serious = $4, started_on = $5, notified_on = $6, closed = $7, repairs = $8::jsonb
WHERE vehicle_id = $1 AND id = $9`;

export const DELETE_FAULT_SQL = 'DELETE FROM vehicle_faults WHERE vehicle_id = $1 AND id = $2';

/** A sold car keeps its history under 'VIN#retired:<id>'. */
export const CARS_TO_WATCH_SQL = "SELECT id FROM vehicles WHERE vin NOT LIKE '%#retired:%' ORDER BY id";

export const SENT_ALERTS_SQL = `
SELECT metadata->>'dedupe_key' AS key, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at
FROM alert_events WHERE vehicle_id = $1 AND alert_type = $2`;
