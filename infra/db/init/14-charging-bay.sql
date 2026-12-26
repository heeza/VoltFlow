BEGIN;

-- FALSE where overstaying in a charging bay is not fined: a house, or a complex under 100 homes. Only the owner knows.
ALTER TABLE user_saved_locations ADD COLUMN IF NOT EXISTS charging_limit_applies BOOLEAN NOT NULL DEFAULT TRUE;

COMMIT;
