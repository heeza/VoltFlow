/** Vehicles with the odometer the snapshot needs. $1 = limit. */
export const LOAD_SOH_VEHICLES_SQL = `
SELECT v.id AS vehicle_id,
       v.model_code,
       v.trim_badging,
       v.model_year,
       v.battery_capacity_kwh,
       (SELECT t.odometer_km
        FROM telemetry_samples t
        WHERE t.vehicle_id = v.id AND t.odometer_km IS NOT NULL
        ORDER BY t.ts DESC
        LIMIT 1) AS odometer_km
FROM vehicles v
ORDER BY v.id
LIMIT $1
`.trim();

/**
 * Finished charges since $2 with the mean outside temperature during each session.
 * shortcut: one correlated telemetry lookup per charge on (vehicle_id, ts DESC); batch
 * it with a single window query if a fleet ever makes this the slow part of the day.
 */
export const LOAD_RECENT_CHARGES_SQL = `
SELECT c.start_soc,
       c.end_soc,
       c.energy_added_kwh,
       (SELECT avg(t.outside_temp_c)
        FROM telemetry_samples t
        WHERE t.vehicle_id = c.vehicle_id
          AND t.ts >= c.started_at
          AND t.ts <= c.ended_at
          AND t.outside_temp_c IS NOT NULL) AS avg_outside_temp_c
FROM charges c
WHERE c.vehicle_id = $1
  AND c.status = 'COMPLETED'
  AND c.ended_at IS NOT NULL
  AND c.ended_at >= $2::timestamptz
  AND c.start_soc IS NOT NULL
  AND c.end_soc IS NOT NULL
  AND c.energy_added_kwh IS NOT NULL
ORDER BY c.ended_at DESC
`.trim();

/** IdealBatteryRange / BatteryLevel readings since $2 for the secondary indicator. */
export const LOAD_RANGE_SAMPLES_SQL = `
SELECT battery_level, ideal_range_km
FROM telemetry_samples
WHERE vehicle_id = $1
  AND ts >= $2::timestamptz
  AND battery_level IS NOT NULL
  AND ideal_range_km IS NOT NULL
`.trim();

/** One row per vehicle per day; re-running the worker only refreshes the same row. */
export const UPSERT_SNAPSHOT_SQL = `
INSERT INTO battery_health_snapshots (
  vehicle_id, recorded_date, odometer_km, estimated_capacity_kwh, soh_percent, range_based_full_range_km
) VALUES ($1, $2::date, $3, $4, $5, $6)
ON CONFLICT (vehicle_id, recorded_date) DO UPDATE
SET odometer_km = EXCLUDED.odometer_km,
    estimated_capacity_kwh = EXCLUDED.estimated_capacity_kwh,
    soh_percent = EXCLUDED.soh_percent,
    range_based_full_range_km = EXCLUDED.range_based_full_range_km
`.trim();

/**
 * Cohort percentile of one day (docs/04 §2.2): model_code + trim_badging + model_year +
 * 20,000 km odometer bucket. Cohorts smaller than 5 vehicles get NULL. $1 = recorded_date.
 */
export const UPDATE_PEER_PERCENTILES_SQL = `
WITH cohort AS (
  SELECT s.id,
         s.soh_percent,
         v.model_code,
         v.trim_badging,
         v.model_year,
         floor(COALESCE(s.odometer_km, 0) / 20000) AS odometer_bucket
  FROM battery_health_snapshots s
  JOIN vehicles v ON v.id = s.vehicle_id
  WHERE s.recorded_date = $1::date
),
ranked AS (
  SELECT id,
         count(*) OVER (PARTITION BY model_code, trim_badging, model_year, odometer_bucket) AS cohort_size,
         PERCENT_RANK() OVER (
           PARTITION BY model_code, trim_badging, model_year, odometer_bucket
           ORDER BY soh_percent
         ) AS rank
  FROM cohort
)
UPDATE battery_health_snapshots s
SET peer_percentile = CASE WHEN r.cohort_size >= 5 THEN round((r.rank * 100)::numeric, 2) ELSE NULL END,
    peer_cohort_size = r.cohort_size
FROM ranked r
WHERE s.id = r.id
`.trim();

/** Latest daily snapshots since $2, with an optional row limit. */
export const LOAD_SNAPSHOTS_SQL = `
SELECT recorded_date,
       odometer_km,
       estimated_capacity_kwh,
       soh_percent,
       peer_percentile,
       peer_cohort_size,
       range_based_full_range_km
FROM battery_health_snapshots
WHERE vehicle_id = $1 AND ($2::date IS NULL OR recorded_date >= $2::date)
ORDER BY recorded_date DESC
LIMIT $3
`.trim();
