BEGIN;

-- Identity comes from the verified provider subject. Emails may be shared or unavailable.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS auth_subject TEXT,
    ALTER COLUMN email DROP NOT NULL,
    DROP CONSTRAINT IF EXISTS users_email_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_auth_identity ON users (auth_provider, auth_subject);

CREATE TABLE IF NOT EXISTS user_refresh_families (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_user_refresh_families_user ON user_refresh_families (user_id);

-- shortcut: spent digests remain until account deletion, prune expired/revoked families as volume grows
CREATE TABLE IF NOT EXISTS user_refresh_tokens (
    token_hash TEXT PRIMARY KEY,
    family_id UUID NOT NULL REFERENCES user_refresh_families(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_user_refresh_tokens_family ON user_refresh_tokens (family_id);

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS store_purchase_id TEXT,
    ADD COLUMN IF NOT EXISTS store_verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_subscriptions_store_purchase
    ON subscriptions (store_provider, store_purchase_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions (user_id);

COMMIT;
