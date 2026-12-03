-- VoltFlow Tesla live-integration indexes.
-- Safe to re-run. docker-entrypoint-initdb.d applies this only on a fresh data volume.
-- Existing volumes: psql "$DATABASE_URL" -f infra/db/init/02-tesla-live.sql

CREATE UNIQUE INDEX IF NOT EXISTS uq_tesla_accounts_user_sub
    ON tesla_accounts (user_id, tesla_user_sub);
