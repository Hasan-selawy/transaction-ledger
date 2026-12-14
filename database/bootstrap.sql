-- Run before Flyway, on both new databases and existing demo volumes.
\getenv app_password APP_DB_PASSWORD
SELECT 'CREATE ROLE ledger_app LOGIN'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ledger_app') \gexec
ALTER ROLE ledger_app WITH PASSWORD :'app_password';
