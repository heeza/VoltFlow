/**
 * Drives read model. $1 = vehicleId, $2 = from (nullable), $3 = to (nullable),
 * $4 = cursor started_at (nullable), $5 = cursor id (nullable), $6 = limit.
 * Only completed drives with an end time; newest first, (started_at, id) keyset.
 * Under 0.1 km the car only changed gear or moved within its bay, which nobody calls a drive.
 */
export const LIST_DRIVES_SQL = `
SELECT d.id,
       d.started_at,
       d.ended_at,
       d.distance_km,
       d.start_soc,
       d.end_soc,
       d.avg_outside_temp_c,
       ST_Y(d.start_location::geometry) AS start_lat,
       ST_X(d.start_location::geometry) AS start_lng,
       ST_Y(d.end_location::geometry) AS end_lat,
       ST_X(d.end_location::geometry) AS end_lng,
       v.battery_capacity_kwh,
       v.model_code,
       v.trim_badging
FROM drives d
JOIN vehicles v ON v.id = d.vehicle_id
WHERE d.vehicle_id = $1
  AND d.status = 'COMPLETED'
  AND d.ended_at IS NOT NULL
  AND (d.distance_km IS NULL OR d.distance_km >= 0.1)
  AND ($2::timestamptz IS NULL OR d.started_at >= $2::timestamptz)
  AND ($3::timestamptz IS NULL OR d.started_at <= $3::timestamptz)
  AND ($4::timestamptz IS NULL OR (d.started_at, d.id) < ($4::timestamptz, $5::uuid))
ORDER BY d.started_at DESC, d.id DESC
LIMIT $6
`.trim();

/** Same filter as LIST_DRIVES_SQL without the cursor; aggregated in the database. $1..$3. */
export const SUMMARY_DRIVES_SQL = `
SELECT count(*)::int AS drive_count,
       COALESCE(SUM(d.distance_km), 0) AS total_distance_km,
       COALESCE(SUM(d.start_soc - d.end_soc), 0) AS total_soc_used,
       COALESCE(SUM(d.distance_km) FILTER (WHERE d.distance_km >= 0.5 AND d.start_soc IS NOT NULL AND d.end_soc IS NOT NULL), 0) AS efficiency_distance_km,
       COALESCE(SUM(d.start_soc - d.end_soc) FILTER (WHERE d.distance_km >= 0.5), 0) AS efficiency_soc_used,
       max(v.battery_capacity_kwh) AS battery_capacity_kwh,
       max(v.model_code) AS model_code,
       max(v.trim_badging) AS trim_badging
FROM drives d
JOIN vehicles v ON v.id = d.vehicle_id
WHERE d.vehicle_id = $1
  AND d.status = 'COMPLETED'
  AND d.ended_at IS NOT NULL
  AND (d.distance_km IS NULL OR d.distance_km >= 0.1)
  AND ($2::timestamptz IS NULL OR d.started_at >= $2::timestamptz)
  AND ($3::timestamptz IS NULL OR d.started_at <= $3::timestamptz)
`.trim();

/** Ownership of the sub-resource: a drive id is only valid under its own vehicle. */
export const FIND_DRIVE_SQL = `
SELECT started_at, ended_at
FROM drives
WHERE id = $2 AND vehicle_id = $1 AND status = 'COMPLETED' AND ended_at IS NOT NULL
LIMIT 1
`.trim();

/**
 * Route points of one drive, at most $3 of them, uniform time bucketing: each bucket
 * keeps its earliest sample. The bucket width is the drive duration divided by the
 * point budget, so short drives keep every sample.
 */
export const LOAD_DRIVE_PATH_SQL = `
WITH bounds AS (
  SELECT started_at, ended_at FROM drives WHERE id = $2 AND vehicle_id = $1
),
samples AS (
  SELECT t.ts,
         ST_Y(t.location::geometry) AS lat,
         ST_X(t.location::geometry) AS lng,
         floor(extract(epoch FROM (t.ts - b.started_at))
               / GREATEST(extract(epoch FROM (b.ended_at - b.started_at)) / $3, 1)) AS bucket
  FROM telemetry_samples t
  CROSS JOIN bounds b
  WHERE t.vehicle_id = $1
    AND t.ts >= b.started_at
    AND t.ts <= b.ended_at
    AND t.location IS NOT NULL
)
SELECT ts, lat, lng
FROM (SELECT DISTINCT ON (bucket) ts, lat, lng, bucket FROM samples ORDER BY bucket, ts) picked
ORDER BY ts
LIMIT $3
`.trim();
