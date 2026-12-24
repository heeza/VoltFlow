export const UPSERT_USER_SQL = `
  INSERT INTO users (auth_provider, auth_subject, email)
  VALUES ($1, $2, $3)
  ON CONFLICT (auth_provider, auth_subject) DO UPDATE
     SET email = COALESCE(EXCLUDED.email, users.email), updated_at = NOW()
  RETURNING id
`;

export const GET_USER_SQL = `
  SELECT id, email, auth_provider AS provider, created_at FROM users WHERE id = $1
`;

/**
 * Run before DELETE_USER_SQL: a charge points at a saved place and a temporary key at its creator without a cascade,
 * so the cars and everything under them have to go first.
 */
export const DELETE_USER_CARS_SQL = 'DELETE FROM tesla_accounts WHERE user_id = $1';
export const DELETE_USER_SQL = 'DELETE FROM users WHERE id = $1';

export const CREATE_FAMILY_SQL = 'INSERT INTO user_refresh_families (id, user_id) VALUES ($1, $2)';

export const CREATE_REFRESH_SQL = `
  INSERT INTO user_refresh_tokens (token_hash, family_id, expires_at)
  VALUES ($1, $2, clock_timestamp() + INTERVAL '30 days')
`;

export const LOCK_FAMILY_SQL = `
  SELECT f.id, f.user_id, f.revoked_at
    FROM user_refresh_tokens t JOIN user_refresh_families f ON f.id = t.family_id
   WHERE t.token_hash = $1
   FOR UPDATE OF f
`;

export const GET_REFRESH_SQL = `
  SELECT used_at, expires_at <= clock_timestamp() AS expired
    FROM user_refresh_tokens WHERE token_hash = $1
`;

export const USE_REFRESH_SQL = 'UPDATE user_refresh_tokens SET used_at = clock_timestamp() WHERE token_hash = $1';
export const REVOKE_FAMILY_SQL = 'UPDATE user_refresh_families SET revoked_at = clock_timestamp() WHERE id = $1';

export const LOGOUT_SQL = `
  UPDATE user_refresh_families f
     SET revoked_at = clock_timestamp()
    FROM user_refresh_tokens t
   WHERE t.token_hash = $1 AND t.family_id = f.id AND f.user_id = $2 AND f.revoked_at IS NULL
`;

export const LOCK_USER_SQL = 'SELECT 1 FROM users WHERE id = $1 FOR UPDATE';
