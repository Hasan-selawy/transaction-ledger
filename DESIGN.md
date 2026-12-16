# Ledger notes

## Database design

![PostgreSQL schema. Each user owns zero or more transactions and sessions. Login attempts are tracked separately by username.](docs/database-design.png)

The [Flyway migrations](backend/src/main/resources/db/migration) define four tables. In the diagram, **PK** identifies a row and **FK** links it to its owner.

- **`users`** stores a unique username and a password hash. The UUID stays the same across sign-ins.
- **`transactions`** links each entry to one user through `user_id`. The Compose application role can read and insert entries. It has no update or delete permission on this table. Each history index starts with `user_id`, then the date or amount, then `id` to break ties across pages.
- **`ledger_sessions`** also references `users.id`. A user can sign in on multiple devices. Each session tracks its current refresh ID, last renewal and expiry. Signing out removes the session and leaves the ledger intact.
- **`login_attempts`** counts attempts until `resets_at`. It uses the submitted username as its key so it can also limit attempts for names with no user account.

## Retrying a save

If the server saves an entry but the response is lost, the [drawer](frontend/src/components/NewTransactionDrawer.vue) keeps the original details and key in memory. The app requests fresh history, but filters or a slow connection can hide the entry. Close and reopen the drawer, then choose **Retry save** to resolve that same request. **Start new entry** discards the pending draft and generates a new key. Use it only for a separate transaction.

The app never retries a write automatically on reconnect. Reloading the page or signing out clears the draft. In that case, check fresh, unfiltered history before re-entering it. The browser does not store the draft or IBAN in local storage.

For the same user and key, the API returns `201` on creation, `200` with the original ID on a matching retry, and `409` if the details differ. Two intentional payments can have identical details and different keys.

I put the unique constraint on `(user_id, idempotency_key)` because two requests can both check for an entry before either saves it. PostgreSQL accepts one insert. The [service](backend/src/main/java/com/hasan/ledger/transaction/TransactionService.java) reads that row after the other insert rolls back.

## Amounts and dates

I send amounts as strings so `"125.50"` keeps both decimal places. Java uses `BigDecimal` and PostgreSQL uses `NUMERIC(19,4)`. The date filter includes the whole last day by stopping just before the next local midnight.

**Outside the demo.** Use HTTPS, `LEDGER_COOKIE_SECURE=true`, trusted `LEDGER_CORS_ORIGINS`, separate database credentials and one private `LEDGER_JWT_SECRET` generated from at least 32 random bytes across all instances. On a fresh database, `LEDGER_DEMO_DATA=` skips the demo accounts and entries. Provision users separately and remove the login hints.
