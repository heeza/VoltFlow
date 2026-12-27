import { ALERT_BODY, ALERT_TITLE, DICTIONARY_JOIN } from '../alerts/alert-inbox-sql';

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
       COALESCE(d.severity, e.severity) AS severity, ${ALERT_TITLE} AS title,
       COALESCE(d.guide_ko, ${ALERT_BODY}) AS body, e.metadata
FROM claimed e JOIN vehicles v ON v.id = e.vehicle_id JOIN tesla_accounts a ON a.id = v.tesla_account_id
${DICTIONARY_JOIN}`;

/** Registering one more device than this drops the user's oldest registration. */
export const MAX_DEVICES_PER_USER = 10;

/**
 * A token held by another account stays there while that account is signed in anywhere, so knowing
 * a token is not enough to silence its owner. Once the owner has signed out everywhere, the phone
 * may belong to a new user and the token moves. No row back = refused, or the user is gone.
 */
export const REGISTER_DEVICE_SQL = `
INSERT INTO user_devices (user_id, platform, push_token, app_version, language)
SELECT id,$2,$3,$4,$5 FROM users WHERE id = $1 FOR KEY SHARE
ON CONFLICT (push_token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform,
  app_version = EXCLUDED.app_version, language = EXCLUDED.language,
  registration = uuid_generate_v4(), registered_at = clock_timestamp()
WHERE user_devices.user_id = EXCLUDED.user_id OR NOT EXISTS (
  SELECT 1 FROM user_refresh_families f JOIN user_refresh_tokens t ON t.family_id = f.id
  WHERE f.user_id = user_devices.user_id AND f.revoked_at IS NULL
    AND t.used_at IS NULL AND t.expires_at > clock_timestamp())
RETURNING id`;

export const PRUNE_DEVICES_SQL = `
DELETE FROM user_devices WHERE id IN (
  SELECT id FROM user_devices WHERE user_id = $1 ORDER BY registered_at DESC, id OFFSET ${MAX_DEVICES_PER_USER})`;
