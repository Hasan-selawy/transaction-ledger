# Secure Ledger

A Vue 3 and Spring Boot application for recording transactions and reviewing an account's history. Monetary amounts use exact decimals. A transaction belongs to the authenticated user, and a correction is a new entry.

## Run locally

Docker Compose builds the stack from a clean checkout.

```sh
docker compose up --build
```

Open [the web app](http://localhost:3000) and sign in as `alice` or `bob` with the local demo password `Password123!`. The first startup seeds 64 entries for Alice and six for Bob. The API is at [localhost:8080](http://localhost:8080/api/transactions), with [Swagger UI](http://localhost:8080/swagger-ui.html) and a [machine-readable OpenAPI 3.0 document](http://localhost:8080/v3/api-docs).

When ports are busy, copy [.env.example](.env.example) to `.env` and set `WEB_PORT=13000` and `BACKEND_PORT=18080` before starting. Open [localhost:13000](http://localhost:13000) and change the Postman `baseUrl` to `http://localhost:18080`. The browser uses the same origin for the API on any mapped web port.

Run `docker compose down` to stop while keeping data. **Removing the database volume permanently deletes the ledger.** Back up any existing data before changing deployments. Flyway can upgrade the original demo database through V101.

## Architecture

```mermaid
flowchart LR
    B[Vue 3 SPA] -- "/api" --> N[nginx]
    N --> A[Spring Boot API]
    R[Postman or Swagger UI] --> A
    A -- "Spring Data JPA and JDBC" --> P[(PostgreSQL 18)]
```

- **Backend** uses Java 21, Spring Boot 4.2, Spring Security, Hibernate, Flyway and springdoc. Controllers accept DTOs, services enforce business rules, and repository reads explicitly include the owner. Open Session in View is disabled.
- **Frontend** uses Vue 3 with the Composition API, TypeScript, Tailwind CSS 4 and Vite. Pinia manages authentication. Vue Router guards private routes. TanStack Vue Query keys include account and session IDs. Typed services use a shared fetch wrapper.
- **Storage** uses a named PostgreSQL volume with no published database port. A one-shot `db-setup` service provisions the application role and exits successfully. Flyway uses separate owner credentials. The runtime role can read users, manage sessions, and SELECT or INSERT transactions. It cannot UPDATE or DELETE ledger entries. The API container runs as a non-root user.
- **Interface** uses a green-bar statement layout. Narrow screens show complete entries with wrapping identifiers and a sort menu. Date, sort and page changes participate in browser history. Filters convert inclusive local calendar days to a half-open UTC range. Light and dark themes follow the OS. A native dialog manages focus and the Escape key.

## API

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/api/auth/login` | Send `username` and `password`. Receive an access token, account and session identifiers, and an HttpOnly refresh cookie. |
| POST | `/api/auth/refresh` | Exchange the current cookie once for a renewed access token and cookie. |
| POST | `/api/auth/logout` | Revoke the cookie's session and clear the cookie. Returns 204. |
| POST | `/api/transactions` | Create an entry. Returns 201 with `Location`, or 200 with `Idempotent-Replayed: true` on an identical retry. |
| GET | `/api/transactions` | Filter and sort the signed-in user's history. Pages are zero-based. |
| GET | `/api/transactions/{id}` | Returns one entry. Missing entries and entries belonging to another account both return 404. |

Send the access token in `Authorization: Bearer <token>` for transaction endpoints. An example request body follows.

```json
{
  "amount": "1250.50",
  "currency": "EUR",
  "description": "Invoice 41",
  "counterpartyIban": "DE89 3704 0044 0532 0130 00"
}
```

Use `page`, `size` (1–100), `sortBy` (`createdAt` or `amount`), `direction` (`asc` or `desc`), `from` (inclusive) and `to` (exclusive). Date bounds are ISO instants. For example, `GET /api/transactions?from=2026-11-01T00:00:00Z&to=2026-12-01T00:00:00Z&sortBy=amount&direction=asc` returns November entries in ascending nominal amount order. There is no FX conversion, balance calculation or debit/credit flag.

API validation failures use HTTP 422 with Problem Details and an `errors` array of `field` and `message` pairs. Malformed parameters return 400. Middleware failures can have different bodies. The client handles HTTP status independently.

### Integrity

- Positive amounts up to 1,000,000,000 use `BigDecimal` and `NUMERIC(19,4)`. Inputs allow at most four fractional digits including trailing zeros. Nonzero precision must fit the currency. Responses carry decimal strings. The UI preserves the returned scale, including trailing zeros, independently of browser currency data.
- The API accepts uppercase codes recognized by Java Currency with defined minor units. The entry form offers EUR, USD, GBP, CHF, SEK, NOK, DKK, PLN, CZK, HUF, JPY, BHD, CLF and MGA. The dashboard can display other API currencies.
- IBAN validation checks the general pattern and mod-97 checksum. It cannot verify the account exists. Entries store compact uppercase IBANs and descriptions up to 140 characters.
- Supply a unique `Idempotency-Key` of 8–64 letters, digits, hyphens or underscores per intended write. A database uniqueness constraint scopes it to the account. Reusing the key for a different payload returns 409. Without a key, each POST is independent.
- The form never queues offline submissions. After a lost response it locks the original details and key for a safe retry. Review history before starting a separate transaction. Reloading discards the in-memory draft and retry key.

### Sessions and deployment

The SPA keeps access tokens in memory. An HS256 access JWT lasts at most 15 minutes. The server verifies issuer, lifetime, token kind and live session membership. The refresh cookie is HttpOnly, SameSite Strict and limited to `/api/auth`. Refresh replaces its identifier atomically without extending the original eight-hour deadline. A session also expires after 30 minutes without renewal. The SPA checks for inactivity at renewal. Logout revokes the server session, including its access tokens.

Tabs use browser storage events to clear private state on sign-in or sign-out. Storage contains only a random change notification and a pending sign-out flag. The client blocks automatic restoration after a failed logout. A change during refresh cannot silently transfer drafts or retry a write under another identity.

The Compose profile is a **local HTTP demo**. Both published ports bind to 127.0.0.1. The demo uses `LEDGER_COOKIE_SECURE=false` for local HTTP browser compatibility. The standalone API defaults to Secure cookies. The container generates an ephemeral JWT signing key if none is set, so restarting it ends existing logins. For an external deployment use TLS, `LEDGER_COOKIE_SECURE=true`, a private random signing key of at least 32 characters, separate database passwords, and explicit trusted origins. Use a **fresh** database with `LEDGER_DEMO_DATA=` to omit demo users and entries. This setting does not erase existing accounts.

nginx rate-limits browser sign-in bursts and sets security headers on the SPA. Direct API callers bypass nginx, so restrict direct access and apply production limits at the gateway. Bearer authentication protects ledger operations. The cookie-backed endpoints rely on SameSite and the configured origin policy. Keep the reverse proxy same-origin. `LEDGER_CORS_ORIGINS` accepts a comma-separated list for direct clients. Review CSRF controls before changing the cookie or origin model.

### Query behavior

The date index starts with `user_id`, followed by `created_at DESC, id DESC`. A second index orders by `user_id, amount, id`. The ID breaks ties. The service rejects offsets outside JPA's integer range.

On PostgreSQL 18 with 100,000 temporary rows and sequential scans enabled, the default one-day query below used `Index Scan using idx_transactions_user_created_at`. Its count used a bitmap index scan. Results depend on distribution and statistics. On a small demo table a sequential scan can be cheaper.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM transactions
WHERE user_id = '0b6a7c1e-1d2f-4a51-9a2e-6f1f0e3a1001'
  AND created_at >= '2026-11-01T00:00:00Z'
  AND created_at <  '2026-11-02T00:00:00Z'
ORDER BY created_at DESC, id DESC LIMIT 20;
```

Narrow date filters combined with amount sorting may scan many out-of-range entries. Measure realistic windows and account sizes before adding more indexes. For very deep or rapidly changing histories, consider keyset pagination. Offset pages can shift when new entries arrive.

## Verification

Import [the Postman collection](postman_collection.json) and run it in order against a disposable demo. It creates a transaction, checks exact amounts, safe retries, dates, owner isolation and session revocation, and signs out. The default base URL is `http://localhost:8080`.

The automated checks need Docker, Java 21, Node 24 and Google Chrome. The browser check builds a disposable Compose project with random loopback ports and removes its own test volume afterward. Run these commands from the repository root.

**macOS or Linux**

```sh
(cd backend && ./mvnw test)
(cd frontend && npm ci && npm test && npm run build && npm run test:e2e)
```

**Windows PowerShell**

```powershell
Push-Location backend
.\mvnw.cmd test
Pop-Location
Push-Location frontend
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
Pop-Location
```

[CI](.github/workflows/checks.yml) runs Testcontainers against PostgreSQL, Vitest, Vue type checking, the production bundle and the browser/API checks.

## Development

For frontend changes, start `docker compose up -d --build backend` from the root. Then run `npm ci` and `npm run dev` inside `frontend`. Vite serves [localhost:5173](http://localhost:5173) and proxies `/api` to port 8080. Set `VITE_API_PROXY` if the API uses a different port.

For a standalone JVM, provide a reachable PostgreSQL instance first. Compose keeps its database internal. Configure `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, and `LEDGER_JWT_SECRET`. Supply separate `SPRING_FLYWAY_USER` and `SPRING_FLYWAY_PASSWORD` if the application role cannot migrate. Run `./mvnw spring-boot:run` or `.\mvnw.cmd spring-boot:run` inside `backend`. Use another terminal for Vite.
