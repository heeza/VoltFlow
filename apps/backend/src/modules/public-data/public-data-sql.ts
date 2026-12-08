/** Every statement is parameterized; array parameters carry one value per row of the batch. */

/** $1 = job */
export const INSERT_SYNC_RUN_SQL = `
INSERT INTO public_data_sync_runs (job, status) VALUES ($1, 'RUNNING') RETURNING id
`.trim();

/** $1 = run id, $2 = status, $3 = counts (json), $4 = error or null */
export const FINISH_SYNC_RUN_SQL = `
UPDATE public_data_sync_runs
SET status = $2, finished_at = NOW(), counts = $3::jsonb, error = $4
WHERE id = $1
`.trim();

/** $1 = job, $2 = ISO timestamp of the KST day start. */
export const HAS_SUCCESSFUL_RUN_SQL = `
SELECT 1 FROM public_data_sync_runs
WHERE job = $1 AND status = 'SUCCEEDED' AND started_at >= $2
LIMIT 1
`.trim();

export const LAST_RUN_PER_JOB_SQL = `
SELECT DISTINCT ON (job) job, status, started_at, finished_at, counts, error
FROM public_data_sync_runs
ORDER BY job, started_at DESC
`.trim();

/** $1 = codes, $2 = names. Seeded providers keep their row. */
export const UPSERT_PROVIDERS_SQL = `
INSERT INTO kr_charging_providers (code, name_ko)
SELECT code, name_ko FROM unnest($1::text[], $2::text[]) AS p(code, name_ko)
ON CONFLICT (code) DO NOTHING
`.trim();

export const LOAD_PROVIDER_IDS_SQL = 'SELECT id, code FROM kr_charging_providers WHERE code = ANY($1)';

/**
 * $1 provider ids, $2 stat ids, $3 names, $4 addresses, $5 charger types, $6 lats, $7 lngs.
 * One row per station: a repeat updates it in place.
 */
export const UPSERT_STATIONS_SQL = `
INSERT INTO kr_charging_stations (provider_id, external_stat_id, name, address, charger_type, location)
SELECT provider_id, external_stat_id, name, address, charger_type,
       ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::float8[], $7::float8[])
     AS s(provider_id, external_stat_id, name, address, charger_type, lat, lng)
ON CONFLICT (external_stat_id) DO UPDATE SET
    provider_id = EXCLUDED.provider_id,
    name = EXCLUDED.name,
    address = EXCLUDED.address,
    charger_type = EXCLUDED.charger_type,
    location = EXCLUDED.location,
    updated_at = NOW()
`.trim();

export const COUNT_STATIONS_SQL = 'SELECT count(*)::int AS n FROM kr_charging_stations';

/** $1 product codes, $2 trade dates (YYYY-MM-DD), $3 prices. */
export const UPSERT_FUEL_PRICES_SQL = `
INSERT INTO fuel_prices (product_code, trade_date, price_krw_per_liter)
SELECT product_code, trade_date, price_krw_per_liter
FROM unnest($1::text[], $2::date[], $3::numeric[]) AS f(product_code, trade_date, price_krw_per_liter)
ON CONFLICT (product_code, trade_date) DO UPDATE SET
    price_krw_per_liter = EXCLUDED.price_krw_per_liter,
    updated_at = NOW()
`.trim();

/** Dates are read as text on purpose: a DATE parsed as a local-time Date shifts by a day outside UTC. */
export const LATEST_FUEL_PRICE_SQL = `
SELECT trade_date::text AS trade_date, price_krw_per_liter
FROM fuel_prices WHERE product_code = $1 ORDER BY trade_date DESC LIMIT 1
`.trim();

export const LATEST_FUEL_PRICE_DATE_SQL = 'SELECT max(trade_date)::text AS trade_date FROM fuel_prices';
