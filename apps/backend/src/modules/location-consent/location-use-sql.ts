export const LOCATION_USE_KINDS = ['COLLECT', 'CHARGE_COST', 'ALERT', 'AUTOMATION', 'WEATHER', 'VIEW'] as const;
export type LocationUseKind = (typeof LOCATION_USE_KINDS)[number];

/** Ends an INSERT into location_use_log. A repeat within the minute writes nothing. */
export const LOCATION_USE_CONFLICT = `
ON CONFLICT (user_id, hour, kind, vehicle_id) DO UPDATE SET last_at = EXCLUDED.last_at
WHERE location_use_log.last_at < EXCLUDED.last_at - interval '1 minute'`;

/** Who a location leaves the server to. Change it together with the provider; older records keep theirs. */
const WEATHER_RECIPIENT = 'MET Norway';

/** $1 = vehicle ids, $2 = kind. A user without consent has no location to use, so nothing is logged. */
export const LOG_LOCATION_USE_SQL = `
INSERT INTO location_use_log (user_id, vehicle_id, kind, hour, first_at, last_at, recipient)
SELECT u.id, v.id, $2, date_trunc('hour', now()), now(), now(), CASE WHEN $2 = 'WEATHER' THEN '${WEATHER_RECIPIENT}' END
FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
JOIN users u ON u.id = a.user_id
WHERE v.id = ANY($1::uuid[]) AND u.location_consent <> 'NONE'
${LOCATION_USE_CONFLICT}`;

/** Every car of one user, for the account backup. $1 = user id. */
export const LOG_ACCOUNT_VIEW_SQL = `
INSERT INTO location_use_log (user_id, vehicle_id, kind, hour, first_at, last_at)
SELECT u.id, v.id, 'VIEW', date_trunc('hour', now()), now(), now()
FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
JOIN users u ON u.id = a.user_id
WHERE u.id = $1 AND u.location_consent <> 'NONE'
${LOCATION_USE_CONFLICT}`;
