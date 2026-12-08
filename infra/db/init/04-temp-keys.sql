-- Temporary smart key lookup by token uses temporary_keys.access_token's unique index.
CREATE INDEX IF NOT EXISTS idx_temp_keys_vehicle_created
    ON temporary_keys (vehicle_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_temp_keys_unrevoked_expiry
    ON temporary_keys (vehicle_id, expires_at)
    WHERE revoked_at IS NULL;

-- Account deletion must not be blocked by keys the user created on a vehicle that has since
-- been resold (that vehicle row belongs to the previous owner's retired history).
ALTER TABLE temporary_keys DROP CONSTRAINT IF EXISTS temporary_keys_created_by_fkey;
ALTER TABLE temporary_keys ADD CONSTRAINT temporary_keys_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;
