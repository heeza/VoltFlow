ALTER TABLE automation_rules
    ADD COLUMN IF NOT EXISTS last_evaluated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_automation_rules_vehicle ON automation_rules (vehicle_id);

CREATE TABLE IF NOT EXISTS automation_runs (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_id      UUID NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
    fired_at     TIMESTAMPTZ NOT NULL,
    started_at   TIMESTAMPTZ NOT NULL,
    finished_at  TIMESTAMPTZ,
    actions      JSONB NOT NULL,
    outcomes     JSONB NOT NULL,
    UNIQUE (rule_id, fired_at)
);
