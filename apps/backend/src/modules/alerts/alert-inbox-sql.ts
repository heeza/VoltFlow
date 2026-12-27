/**
 * Words for a car's alert code (infra/db/init/15-alert-words.sql). A car sends 'UI_a002_DoorOpen':
 * the whole name wins, then 'UI_a002', then 'UI', which only says what part of the car it is about.
 */
export const DICTIONARY_JOIN = `
LEFT JOIN LATERAL (
  SELECT w.severity, w.title_ko, NULLIF(w.guide_ko, '') AS guide_ko FROM vehicle_alert_dictionary w
  WHERE e.alert_type = 'VEHICLE_ALERT_CODE' AND w.alert_name IN (
    e.metadata->>'alert_name',
    substring(e.metadata->>'alert_name' FROM '^[A-Za-z0-9]+_[a-z][0-9]+'),
    substring(e.metadata->>'alert_name' FROM '^[A-Za-z0-9]+'))
  ORDER BY length(w.alert_name) DESC LIMIT 1
) d ON TRUE`;

/** A raw code never becomes a title. Without a guide the body names the code, for the service centre. */
export const ALERT_TITLE = `COALESCE(d.title_ko, CASE WHEN e.alert_type = 'VEHICLE_ALERT_CODE'
         THEN '차에서 보낸 알림' ELSE e.title END)`;
export const ALERT_BODY = `CASE
         WHEN e.alert_type <> 'VEHICLE_ALERT_CODE' THEN e.body
         WHEN d.guide_ko IS NULL THEN '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: '
           || COALESCE(substring(e.metadata->>'alert_name' FROM '^[A-Za-z0-9]+_[a-z][0-9]+'), e.metadata->>'alert_name', '없음')
         WHEN e.metadata->>'ended_at' IS NOT NULL THEN '지금은 해제된 알림입니다.'
         ELSE '차에 떠 있는 알림입니다.' END`;

export const INBOX_SQL = `
SELECT e.id, e.vehicle_id AS "vehicleId", e.alert_type AS type, COALESCE(d.severity, e.severity) AS severity,
       ${ALERT_TITLE} AS title, ${ALERT_BODY} AS body, d.guide_ko AS guide, e.metadata, e.is_read AS "isRead",
       to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"
FROM alert_events e ${DICTIONARY_JOIN}
WHERE e.vehicle_id = $1 AND ($2::boolean IS NULL OR e.is_read <> $2)
  AND ($3::text IS NULL OR e.alert_type = $3)
  AND ($4::timestamptz IS NULL OR (e.created_at,e.id) < ($4::timestamptz,$5::uuid))
ORDER BY e.created_at DESC, e.id DESC LIMIT $6`;

/** Alerts of one vehicle since $2 for the Pro analysis; drain figures only from PHANTOM_DRAIN metadata. */
export const ANALYSIS_ROWS_SQL = `
SELECT e.alert_type AS type,
       to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
       CASE WHEN e.alert_type = 'PHANTOM_DRAIN' AND jsonb_typeof(e.metadata->'rate_pct_per_hour') = 'number'
            THEN (e.metadata->>'rate_pct_per_hour')::float8 END AS "ratePctPerHour",
       CASE WHEN e.alert_type = 'PHANTOM_DRAIN' AND jsonb_typeof(e.metadata->'drop_pct') = 'number'
            THEN (e.metadata->>'drop_pct')::float8 END AS "dropPct"
FROM alert_events e
WHERE e.vehicle_id = $1 AND e.created_at >= $2
ORDER BY e.created_at DESC, e.id DESC LIMIT $3`;
