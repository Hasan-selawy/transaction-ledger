CREATE TABLE login_attempts (
    bucket      TEXT PRIMARY KEY,
    attempts    INTEGER NOT NULL,
    resets_at   TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_login_attempts_reset ON login_attempts (resets_at);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ledger_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON login_attempts TO ledger_app;
    END IF;
END $$;
