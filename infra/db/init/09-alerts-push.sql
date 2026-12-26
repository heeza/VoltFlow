BEGIN;

CREATE TABLE IF NOT EXISTS vehicle_alert_dictionary (
    alert_name TEXT PRIMARY KEY,
    severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'WARNING', 'INFO')),
    title_ko TEXT NOT NULL,
    guide_ko TEXT NOT NULL
);

-- The words themselves are in 15-alert-words.sql.

CREATE TABLE IF NOT EXISTS user_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('ios','android')),
    push_token TEXT NOT NULL UNIQUE,
    app_version TEXT,
    registration UUID NOT NULL DEFAULT uuid_generate_v4()
);
CREATE INDEX IF NOT EXISTS idx_user_devices_owner ON user_devices(user_id);

CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    types JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(types) = 'object'),
    quiet_hours JSONB
);
ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS pushed_at TIMESTAMPTZ;
ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS push_status TEXT NOT NULL DEFAULT 'pending';
CREATE INDEX IF NOT EXISTS idx_alert_events_inbox ON alert_events(vehicle_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_alert_events_pending ON alert_events(created_at, id) WHERE push_status = 'pending';
COMMIT;
