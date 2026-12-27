BEGIN;

-- The app's language on each phone, for push notifications. NULL (app versions from before the languages) means Korean.
ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS language TEXT;

COMMIT;
