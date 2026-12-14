-- Demo databases already have V100. Keep subsequent schema versions above it.
CREATE TABLE ledger_sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    refresh_id UUID NOT NULL,
    last_renewed TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_ledger_sessions_expiry ON ledger_sessions (expires_at);

-- Compose provisions the restricted application role before running migrations.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ledger_app') THEN
        GRANT USAGE ON SCHEMA public TO ledger_app;
        GRANT SELECT ON users TO ledger_app;
        GRANT SELECT, INSERT ON transactions TO ledger_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ledger_sessions TO ledger_app;
    END IF;
END $$;
