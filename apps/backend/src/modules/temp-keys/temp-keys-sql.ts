const SUMMARY_COLUMNS = 'k.id, k.label, k.allowed_scopes AS scopes, k.expires_at, k.revoked_at, k.created_at';
const OWNER_JOINS = 'JOIN tesla_accounts a ON a.id = v.tesla_account_id';
const OWNED_KEY = 'k.vehicle_id = $1 AND a.user_id = $2';
const ACTIVE_KEY = 'k.revoked_at IS NULL AND k.expires_at > statement_timestamp()';

// The insert runs as a second statement after the per-vehicle lock, so it sees
// keys committed by any issuer that held the lock before this transaction did.
export const LOCK_KEY_CREATOR_SQL = `SELECT pg_advisory_xact_lock(hashtextextended('temp-key-user:' || $1::uuid::text, 0))`;

export const LOCK_OWNED_VEHICLE_SQL = `
SELECT v.id FROM vehicles v ${OWNER_JOINS}
WHERE v.id = $1 AND a.user_id = $2
FOR NO KEY UPDATE OF v FOR SHARE OF a
`;

export const INSERT_TEMP_KEY_SQL = `
WITH month AS (
  SELECT date_trunc('month', statement_timestamp() AT TIME ZONE 'Asia/Seoul') AS start
), quota AS (
  SELECT CASE WHEN $7::integer IS NULL THEN false ELSE (
    SELECT count(*) >= $7 FROM temporary_keys k, month
    WHERE k.created_by = $2
      AND k.created_at >= (month.start AT TIME ZONE 'Asia/Seoul')
      AND k.created_at < ((month.start + interval '1 month') AT TIME ZONE 'Asia/Seoul')
  ) END AS reached
), inserted AS (
  INSERT INTO temporary_keys AS k (vehicle_id, created_by, access_token, label, allowed_scopes, expires_at, created_at)
  SELECT $1, $2, $3, $4, $5, statement_timestamp() + make_interval(mins => $6), statement_timestamp()
  FROM quota
  WHERE NOT quota.reached
    AND (SELECT count(*) FROM temporary_keys k WHERE k.vehicle_id = $1 AND ${ACTIVE_KEY}) < 10
  RETURNING ${SUMMARY_COLUMNS}
)
SELECT quota.reached, inserted.* FROM quota LEFT JOIN inserted ON true
`;

export const LIST_TEMP_KEYS_SQL = `
SELECT ${SUMMARY_COLUMNS}
FROM temporary_keys k JOIN vehicles v ON v.id = k.vehicle_id ${OWNER_JOINS}
WHERE ${OWNED_KEY}
ORDER BY k.created_at DESC, k.id
`;

export const REVOKE_TEMP_KEY_SQL = `
UPDATE temporary_keys k SET revoked_at = COALESCE(k.revoked_at, statement_timestamp())
FROM vehicles v ${OWNER_JOINS}
WHERE v.id = k.vehicle_id AND ${OWNED_KEY} AND k.id = $3
`;

export const TEMP_KEY_USAGE_SQL = `
SELECT COALESCE(k.usage_logs, '[]'::jsonb) AS usage_logs
FROM temporary_keys k JOIN vehicles v ON v.id = k.vehicle_id ${OWNER_JOINS}
WHERE ${OWNED_KEY} AND k.id = $3
`;

export const FIND_ACTIVE_TEMP_KEY_SQL = `
SELECT k.id, k.vehicle_id, k.label, v.display_name AS vehicle_display_name,
       k.allowed_scopes AS scopes, k.expires_at
FROM temporary_keys k JOIN vehicles v ON v.id = k.vehicle_id ${OWNER_JOINS}
WHERE k.access_token = $1 AND ${ACTIVE_KEY} AND a.user_id = k.created_by
`;

// Update the current row atomically so concurrent commands cannot overwrite each other.
export const APPEND_TEMP_KEY_USAGE_SQL = `
UPDATE temporary_keys k
SET usage_logs = (
  SELECT jsonb_agg(entry ORDER BY ordinal)
  FROM (
    SELECT entry, ordinal
    FROM jsonb_array_elements(COALESCE(k.usage_logs, '[]'::jsonb) || jsonb_build_array($2::jsonb))
      WITH ORDINALITY AS entries(entry, ordinal)
    ORDER BY ordinal DESC
    LIMIT 200
  ) AS recent
)
WHERE k.id = $1
`;
