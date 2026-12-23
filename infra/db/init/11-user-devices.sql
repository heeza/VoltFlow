BEGIN;

-- Registration time decides which device goes first when a user passes the device limit.
ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

COMMIT;
