export const EFFECTIVE_SUBSCRIPTION_SQL = `
  SELECT COALESCE(sub.plan, 'FREE') AS plan, sub.expires_at
    FROM users u
    LEFT JOIN LATERAL (
      SELECT CASE WHEN lower(s.plan_code) IN ('founders', 'founders_lifetime') THEN 'FOUNDERS'
                  ELSE 'PRO' END AS plan, s.expires_at
        FROM subscriptions s
       WHERE s.user_id = u.id AND s.status = 'active'
         AND lower(s.plan_code) IN ('pro', 'pro_monthly', 'pro_yearly', 'founders', 'founders_lifetime')
         AND (s.expires_at > NOW() OR (s.expires_at IS NULL AND lower(s.plan_code) = 'founders_lifetime'))
       ORDER BY (lower(s.plan_code) IN ('founders', 'founders_lifetime')) DESC, s.expires_at DESC NULLS FIRST
       LIMIT 1
    ) sub ON TRUE
   WHERE u.id = $1
`;

export const SAVE_PURCHASE_SQL = `
  INSERT INTO subscriptions (user_id, plan_code, store_provider, store_purchase_id, expires_at, store_verified_at)
  SELECT id, $2, $3, $4, $5, $6 FROM users WHERE id = $1
  ON CONFLICT (store_provider, store_purchase_id) DO UPDATE
     SET plan_code = CASE WHEN subscriptions.store_verified_at >= EXCLUDED.store_verified_at
                          THEN subscriptions.plan_code ELSE EXCLUDED.plan_code END,
         expires_at = CASE WHEN subscriptions.store_verified_at >= EXCLUDED.store_verified_at
                           THEN subscriptions.expires_at ELSE EXCLUDED.expires_at END,
         status = CASE WHEN subscriptions.store_verified_at >= EXCLUDED.store_verified_at
                       THEN subscriptions.status ELSE 'active' END,
         store_verified_at = GREATEST(subscriptions.store_verified_at, EXCLUDED.store_verified_at),
         updated_at = NOW()
   WHERE subscriptions.user_id = EXCLUDED.user_id
  RETURNING id
`;

/** True when the user (SQL expression) has an active PRO or FOUNDERS plan; mirrors EFFECTIVE_SUBSCRIPTION_SQL. */
export const hasPaidPlanSql = (userIdExpr: string): string => `EXISTS (
  SELECT 1 FROM subscriptions s
   WHERE s.user_id = ${userIdExpr} AND s.status = 'active'
     AND lower(s.plan_code) IN ('pro', 'pro_monthly', 'pro_yearly', 'founders', 'founders_lifetime')
     AND (s.expires_at > NOW() OR (s.expires_at IS NULL AND lower(s.plan_code) = 'founders_lifetime'))
)`;
