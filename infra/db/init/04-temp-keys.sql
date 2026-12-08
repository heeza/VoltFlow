-- Temporary smart key lookup by token uses temporary_keys.access_token's unique index.
CREATE INDEX IF NOT EXISTS idx_temp_keys_vehicle_created
    ON temporary_keys (vehicle_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_temp_keys_unrevoked_expiry
    ON temporary_keys (vehicle_id, expires_at)
    WHERE revoked_at IS NULL;
