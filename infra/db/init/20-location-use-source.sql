BEGIN;

-- 위치정보법 제2조 제4호와 제5호: a use record also says how the location was obtained and who received it.
-- Stored with the record, so changing a provider later cannot rewrite who received the older ones.
ALTER TABLE location_use_log ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'Tesla';
ALTER TABLE location_use_log ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'FLEET_TELEMETRY';

-- The weather went to Open-Meteo until the code moved to MET Norway on 2026-12-29 06:20 UTC. Runs once, with the column.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'location_use_log' AND column_name = 'recipient') THEN
    ALTER TABLE location_use_log ADD COLUMN recipient TEXT;
    UPDATE location_use_log
    SET recipient = CASE WHEN last_at < '2026-12-29T06:20:00Z' THEN 'Open-Meteo' ELSE 'MET Norway' END
    WHERE kind = 'WEATHER';
  END IF;
END $$;

COMMIT;
