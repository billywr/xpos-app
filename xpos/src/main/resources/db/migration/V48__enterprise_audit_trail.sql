-- Enterprise-Grade Audit Trail & User Activity Tracking

ALTER TABLE audit_log
    ALTER COLUMN org_id DROP NOT NULL,
    ALTER COLUMN entity_id DROP NOT NULL;

ALTER TABLE audit_log
    ADD COLUMN IF NOT EXISTS actor_type TEXT NOT NULL DEFAULT 'USER',
    ADD COLUMN IF NOT EXISTS actor_iam_user_id TEXT,
    ADD COLUMN IF NOT EXISTS actor_display_name TEXT,
    ADD COLUMN IF NOT EXISTS module TEXT NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN IF NOT EXISTS resource_display_name TEXT,
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS changes_json JSONB,
    ADD COLUMN IF NOT EXISTS outcome TEXT NOT NULL DEFAULT 'SUCCESS',
    ADD COLUMN IF NOT EXISTS failure_reason TEXT,
    ADD COLUMN IF NOT EXISTS ip_address TEXT,
    ADD COLUMN IF NOT EXISTS user_agent TEXT,
    ADD COLUMN IF NOT EXISTS session_id TEXT,
    ADD COLUMN IF NOT EXISTS request_id TEXT,
    ADD COLUMN IF NOT EXISTS metadata_json JSONB,
    ADD COLUMN IF NOT EXISTS retention_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_audit_log_org_created_at
    ON audit_log (org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_org_module_time
    ON audit_log (org_id, module, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_org_action_time
    ON audit_log (org_id, action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_org_outcome_time
    ON audit_log (org_id, outcome, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_org_actor_time
    ON audit_log (org_id, actor_staff_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_request_id
    ON audit_log (request_id);

CREATE INDEX IF NOT EXISTS idx_audit_log_ip_time
    ON audit_log (ip_address, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF current_setting('xpos.audit_retention_purge', true) = 'true' AND TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'audit_log records are immutable and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON audit_log;
CREATE TRIGGER trg_audit_log_immutable
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_log_mutation();

ALTER TABLE org
    ADD COLUMN IF NOT EXISTS audit_trail_enabled BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS audit_retention_days INTEGER NOT NULL DEFAULT 365;

CREATE TABLE IF NOT EXISTS staff_permission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES org(id) ON DELETE CASCADE,
    staff_user_id UUID NOT NULL REFERENCES staff_user(id) ON DELETE CASCADE,
    permission TEXT NOT NULL,
    granted BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_staff_permission_org_user_perm UNIQUE (org_id, staff_user_id, permission)
);

CREATE INDEX IF NOT EXISTS idx_staff_permission_org_user
    ON staff_permission (org_id, staff_user_id);
