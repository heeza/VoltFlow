/** 'pro_trial' is the 14 days VoltFlow gives by itself, without a store. */
const PAID_PLANS = `('pro', 'pro_monthly', 'pro_yearly', 'pro_trial', 'founders', 'founders_lifetime')`;

export const EFFECTIVE_SUBSCRIPTION_SQL = `
  SELECT COALESCE(sub.plan, 'FREE') AS plan, sub.expires_at, COALESCE(sub.trial, FALSE) AS trial
    FROM users u
    LEFT JOIN LATERAL (
      SELECT CASE WHEN lower(s.plan_code) IN ('founders', 'founders_lifetime') THEN 'FOUNDERS'
                  ELSE 'PRO' END AS plan, s.expires_at, lower(s.plan_code) = 'pro_trial' AS trial
        FROM subscriptions s
       WHERE s.user_id = u.id AND s.status = 'active'
         AND lower(s.plan_code) IN ${PAID_PLANS}
         AND (s.expires_at > NOW() OR (s.expires_at IS NULL AND lower(s.plan_code) = 'founders_lifetime'))
       ORDER BY (lower(s.plan_code) IN ('founders', 'founders_lifetime')) DESC, (lower(s.plan_code) = 'pro_trial'), s.expires_at DESC NULLS FIRST
       LIMIT 1
    ) sub ON TRUE
   WHERE u.id = $1
`;

// Results can arrive late or out of order, so only a newer one counts. Apple also reports on earlier periods of the same
// subscription (a refund for last month, for example): those must not touch the period that is running now.
const NEWER = `(subscriptions.store_verified_at IS NULL OR subscriptions.store_verified_at < EXCLUDED.store_verified_at)
  AND (EXCLUDED.store_provider <> 'apple' OR subscriptions.expires_at IS NULL OR $8::timestamptz >= subscriptions.expires_at)`;
const newer = (column: string): string =>
  `${column} = CASE WHEN ${NEWER} THEN EXCLUDED.${column} ELSE subscriptions.${column} END`;

export const SAVE_PURCHASE_SQL = `
  INSERT INTO subscriptions (user_id, plan_code, store_provider, store_purchase_id, expires_at, store_verified_at, status)
  SELECT id, $2, $3, $4, $5, $6, $7 FROM users WHERE id = $1
  ON CONFLICT (store_provider, store_purchase_id) DO UPDATE
     SET ${['plan_code', 'expires_at', 'status', 'store_verified_at', 'updated_at'].map(newer).join(', ')}
   WHERE subscriptions.user_id = EXCLUDED.user_id
  RETURNING id
`;

/** True when the user (SQL expression) has an active PRO or FOUNDERS plan; mirrors EFFECTIVE_SUBSCRIPTION_SQL. */
export const hasPaidPlanSql = (userIdExpr: string): string => `EXISTS (
  SELECT 1 FROM subscriptions s
   WHERE s.user_id = ${userIdExpr} AND s.status = 'active'
     AND lower(s.plan_code) IN ${PAID_PLANS}
     AND (s.expires_at > NOW() OR (s.expires_at IS NULL AND lower(s.plan_code) = 'founders_lifetime'))
)`;
