import { DICTIONARY_JOIN } from '../alerts/alert-inbox-sql';

// Claim is committed before network I/O. A process crash leaves 'claimed' terminal:
// resending after a lost provider acknowledgement could duplicate a lock-screen alert.
// Only fresh alerts are pushed: turning push on must not replay the whole history.
// shortcut: stale rows stay 'pending' (inbox only); expire them in a sweep if the partial index grows.
export const PUSH_FRESHNESS_HOURS = 6;
export const CLAIM_ALERT_SQL = `
WITH next AS (
  SELECT id FROM alert_events WHERE push_status = 'pending'
    AND created_at > NOW() - INTERVAL '${PUSH_FRESHNESS_HOURS} hours'
  ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1
), claimed AS (
  UPDATE alert_events e SET push_status = 'claimed' FROM next WHERE e.id = next.id RETURNING e.*
)
SELECT e.id, e.vehicle_id AS "vehicleId", a.user_id AS "userId", e.alert_type AS type,
       COALESCE(d.severity, e.severity) AS severity, COALESCE(d.title_ko, e.title) AS title,
       COALESCE(d.guide_ko, e.body) AS body
FROM claimed e JOIN vehicles v ON v.id = e.vehicle_id JOIN tesla_accounts a ON a.id = v.tesla_account_id
${DICTIONARY_JOIN}`;

export const REGISTER_DEVICE_SQL = `
INSERT INTO user_devices (user_id, platform, push_token, app_version)
SELECT id,$2,$3,$4 FROM users WHERE id = $1 FOR KEY SHARE
ON CONFLICT (push_token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform,
  app_version = EXCLUDED.app_version, registration = uuid_generate_v4()
RETURNING id`;
