BEGIN;

-- The day the car was first handed over. Every warranty and the exchange-or-refund rule count from it. Only the owner knows it.
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS delivered_on DATE;

-- A fault the owner follows from the first sign to the repair. repairs: [{requestedOn, finishedOn, recurredOn}], oldest first.
CREATE TABLE IF NOT EXISTS vehicle_faults (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    alert_code  TEXT,
    serious     BOOLEAN NOT NULL DEFAULT FALSE,
    started_on  DATE NOT NULL,
    notified_on DATE,
    closed      BOOLEAN NOT NULL DEFAULT FALSE,
    repairs     JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(repairs) = 'array'),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vehicle_faults_vehicle ON vehicle_faults(vehicle_id, created_at DESC);

-- Codes that point at a part of the car itself. Left out: what the driver did, tyres, chargers and wiring,
-- an empty battery, and power held back for a while (cold, heat), which are no reason to claim a repair.
ALTER TABLE vehicle_alert_dictionary ADD COLUMN IF NOT EXISTS car_fault BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE vehicle_alert_dictionary SET car_fault = alert_name IN (
    'DI_a245','DI_a246','DI_a129','DI_a146','UI_a019',
    'APP_w009','APP_w397','APP_w305','APP_w142','APP_w225','APP_w388','APP_w284',
    'UI_a017','VCSEC_a222','ESP_a118','UI_a020','DI_a222','DI_a203',
    'DI_a138','DI_a139','DI_a137','DI_a063','DI_a012','DI_a019','PM_a092','PMF_a092','PMR_a092',
    'BMS_a027','BMS_a035','BMS_a059','BMS_a151','BMS_a066','BMS_a067','BMS_a068','BMS_a074','BMS_a079','BMS_a123',
    'VCFRONT_a180','VCFRONT_a191','VCFRONT_a496','VCFRONT_a220','VCFRONT_a182','VCFRONT_a216',
    'VCFRONT_a592','VCFRONT_a593','VCFRONT_a596','VCFRONT_a597','VCFRONT_a173','VCFRONT_a402','VCFRONT_a396',
    'CP_a151','PCS_a019','UI_a008','UI_a045','UI_a161');

COMMIT;
