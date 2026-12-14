# Ledger notes

If a save times out, try again in the same [form](frontend/src/components/NewTransactionDrawer.vue). It keeps the original key. If the first save went through, the API returns the same entry, or `409` if you changed the details. Closing the form or reloading loses the key, so check your history before starting over.

I put the unique constraint on `(user_id, idempotency_key)` because two requests can both check for an entry before either saves it. PostgreSQL accepts one insert. The [service](backend/src/main/java/com/hasan/ledger/transaction/TransactionService.java) reads that row after the other insert rolls back.

I send amounts as strings so `"125.50"` keeps both decimal places. Java uses `BigDecimal` and PostgreSQL uses `NUMERIC(19,4)`. The date filter includes the whole last day by stopping just before the next local midnight.

**Outside the demo.** Use HTTPS, `LEDGER_COOKIE_SECURE=true`, trusted `LEDGER_CORS_ORIGINS`, separate database credentials and one private `LEDGER_JWT_SECRET` generated from at least 32 random bytes across all instances. On a fresh database, `LEDGER_DEMO_DATA=` skips the demo accounts and entries. Provision users separately and remove the login hints.
