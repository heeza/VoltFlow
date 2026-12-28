import { hasPaidPlanSql } from '../../subscriptions/subscriptions-sql';

/** Tesla bills by calendar month. The few hours between Korean time and Tesla's own do not matter here. */
const MONTH = `date_trunc('month', now() AT TIME ZONE 'Asia/Seoul')::date`;
const VIN_HASH = `encode(sha256(convert_to(v.vin, 'UTF8')), 'hex')`;

/** One trial per person and per car, and none after a subscription. Expects `v` and `a` (tesla_accounts). */
const TRIAL_AVAILABLE = `(NOT EXISTS (SELECT 1 FROM subscriptions any_sub WHERE any_sub.user_id = a.user_id)
  AND NOT EXISTS (SELECT 1 FROM trial_vehicles t WHERE t.vin_hash = ${VIN_HASH}))`;

/** The config a car should have. $1 = monthly signals of the full config. Expects `v` and `a`. */
const WANTED_MODE = `CASE
  WHEN NOT (${hasPaidPlanSql('a.user_id')} OR ${TRIAL_AVAILABLE}) THEN 'OFF'
  WHEN (SELECT u.signals FROM tesla_usage u WHERE u.user_id = a.user_id AND u.month = ${MONTH}) >= $1 THEN 'LIGHT'
  ELSE 'FULL' END`;

export const WANTED_MODE_SQL = `
SELECT ${WANTED_MODE} AS mode FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE v.id = $2`;

/**
 * Cars whose accepted config does not match the plan, the month's usage, the location consent or 보험료 지킴이.
 * Without a plan only a car that may still be streaming matters. $2 = one owner, or NULL for everyone.
 */
export const OUTDATED_CONFIGS_SQL = `
SELECT id FROM (
  SELECT v.id, v.telemetry_mode, v.telemetry_has_location, vehicle_location_allowed(v.id) AS location, ${WANTED_MODE} AS wanted,
    v.telemetry_has_destination, vehicle_destination_wanted(v.id) AS destination
  FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id
  WHERE v.telemetry_enabled AND v.vin NOT LIKE '%#retired:%' AND ($2::uuid IS NULL OR a.user_id = $2)
    AND ($2::uuid IS NOT NULL OR v.telemetry_config_failed_at IS NULL OR v.telemetry_config_failed_at < now() - interval '6 hours')
) car
WHERE CASE WHEN wanted = 'OFF' THEN telemetry_mode IS DISTINCT FROM 'OFF' AND telemetry_has_location IS NOT NULL
           ELSE telemetry_mode IS DISTINCT FROM wanted OR telemetry_has_location IS DISTINCT FROM location
             OR telemetry_has_destination IS DISTINCT FROM destination END
ORDER BY id LIMIT 200`;

/** One owner's cars that Tesla may still be streaming from. */
export const STREAMING_CARS_SQL = `
SELECT v.id FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE a.user_id = $1 AND v.vin NOT LIKE '%#retired:%'
  AND v.telemetry_has_location IS NOT NULL AND v.telemetry_mode IS DISTINCT FROM 'OFF'
ORDER BY v.id`;

/** $1 = vehicle, $2 = days. Does nothing when there is no trial to give. */
export const START_TRIAL_SQL = `
WITH car AS (
  SELECT a.user_id, ${VIN_HASH} AS vin_hash
  FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id
  WHERE v.id = $1 AND ${TRIAL_AVAILABLE}
), claimed AS (
  INSERT INTO trial_vehicles (vin_hash) SELECT vin_hash FROM car ON CONFLICT DO NOTHING RETURNING vin_hash
)
INSERT INTO subscriptions (user_id, plan_code, store_provider, store_purchase_id, expires_at)
SELECT user_id, 'pro_trial', 'voltflow', 'trial:' || user_id, now() + make_interval(days => $2)
FROM car JOIN claimed USING (vin_hash)
ON CONFLICT (store_provider, store_purchase_id) DO NOTHING
RETURNING expires_at`;

export type MeteredColumn = 'commands' | 'wakes' | 'requests';

const add = (table: string, column: string, amount: string): string => `${column} = ${table}.${column} + ${amount}`;

/** Tesla's list prices in dollars (developer.tesla.com, 2026-12). */
const SPENT_USD = `COALESCE((SELECT commands * 0.001 + wakes * 0.02 + requests * 0.002 + signals / 150000.0
  FROM tesla_usage_total WHERE month = ${MONTH}), 0)::float8`;

/**
 * Checks plan, budget and monthly limit and counts the call, in one statement so that parallel calls cannot pass the limit.
 * $1 = vehicle, $2 = limit, $3 = dollars at which calls stop.
 */
export const reserveSql = (column: 'commands' | 'wakes'): string => `
WITH car AS (
  SELECT a.user_id, ${hasPaidPlanSql('a.user_id')} AS paid, ${TRIAL_AVAILABLE} AS trial_available
  FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE v.id = $1
), budget AS (SELECT ${SPENT_USD} AS spent), used AS (
  INSERT INTO tesla_usage (user_id, month, ${column})
  SELECT user_id, ${MONTH}, 1 FROM car, budget WHERE paid AND spent < $3
  ON CONFLICT (user_id, month) DO UPDATE SET ${add('tesla_usage', column, '1')} WHERE tesla_usage.${column} < $2
  RETURNING 1
), total AS (
  INSERT INTO tesla_usage_total (month, ${column}) SELECT ${MONTH}, 1 FROM used
  ON CONFLICT (month) DO UPDATE SET ${add('tesla_usage_total', column, '1')}
)
SELECT paid, trial_available, spent, EXISTS (SELECT 1 FROM used) AS granted FROM car, budget`;

/** Account and config requests. $1 = user, $2 = limit (NULL = count only). */
export const COUNT_REQUEST_SQL = `
WITH used AS (
  INSERT INTO tesla_usage (user_id, month, requests) VALUES ($1, ${MONTH}, 1)
  ON CONFLICT (user_id, month) DO UPDATE SET ${add('tesla_usage', 'requests', '1')}
  WHERE $2::int IS NULL OR tesla_usage.requests < $2
  RETURNING 1
), total AS (
  INSERT INTO tesla_usage_total (month, requests) SELECT ${MONTH}, 1 FROM used
  ON CONFLICT (month) DO UPDATE SET ${add('tesla_usage_total', 'requests', '1')}
)
SELECT EXISTS (SELECT 1 FROM used) AS granted`;

export const OWNER_OF_VEHICLE_SQL = `
SELECT a.user_id FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE v.id = $1`;

/** $1 = vehicle ids, $2 = signals of each. Rows are locked in one order, so two workers cannot deadlock. */
export const ADD_SIGNALS_SQL = `
WITH counted AS (
  SELECT a.user_id, sum(c.n)::bigint AS n
  FROM unnest($1::uuid[], $2::bigint[]) AS c(vehicle_id, n)
  JOIN vehicles v ON v.id = c.vehicle_id JOIN tesla_accounts a ON a.id = v.tesla_account_id
  GROUP BY a.user_id ORDER BY a.user_id
), used AS (
  INSERT INTO tesla_usage (user_id, month, signals) SELECT user_id, ${MONTH}, n FROM counted
  ON CONFLICT (user_id, month) DO UPDATE SET ${add('tesla_usage', 'signals', 'EXCLUDED.signals')}
)
INSERT INTO tesla_usage_total (month, signals) SELECT ${MONTH}, sum(n) FROM counted HAVING sum(n) > 0
ON CONFLICT (month) DO UPDATE SET ${add('tesla_usage_total', 'signals', 'EXCLUDED.signals')}`;

export const USAGE_OF_USER_SQL = `
SELECT COALESCE(u.commands, 0) AS commands, COALESCE(u.wakes, 0) AS wakes,
       NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = $1)
       AND NOT EXISTS (
         SELECT 1 FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id
         JOIN trial_vehicles t ON t.vin_hash = ${VIN_HASH} WHERE a.user_id = $1
       ) AS trial_available
FROM (SELECT 1) one LEFT JOIN tesla_usage u ON u.user_id = $1 AND u.month = ${MONTH}`;
