export const DICTIONARY_JOIN = `
LEFT JOIN vehicle_alert_dictionary d ON e.alert_type = 'VEHICLE_ALERT_CODE'
  AND d.alert_name = e.metadata->>'alert_name'`;

export const INBOX_SQL = `
SELECT e.id, e.vehicle_id AS "vehicleId", e.alert_type AS type, COALESCE(d.severity, e.severity) AS severity,
       COALESCE(d.title_ko, e.title) AS title, e.body, d.guide_ko AS guide, e.metadata, e.is_read AS "isRead",
       to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"
FROM alert_events e ${DICTIONARY_JOIN}
WHERE e.vehicle_id = $1 AND ($2::boolean IS NULL OR e.is_read <> $2)
  AND ($3::text IS NULL OR e.alert_type = $3)
  AND ($4::timestamptz IS NULL OR (e.created_at,e.id) < ($4::timestamptz,$5::uuid))
ORDER BY e.created_at DESC, e.id DESC LIMIT $6`;
