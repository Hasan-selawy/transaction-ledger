# Secure Ledger

Secure Ledger records transactions for individual accounts. Filter a statement by date or currency, then sort by date or amount. A correction is a new entry.

## Run locally

Start the stack from the repository root.

```sh
docker compose up --build
```

Open [localhost:3000](http://localhost:3000). Both demo accounts use `Password123!`.

1. Sign in as `alice`. A fresh database has 64 entries in her ledger.
2. Choose **New transaction**. Enter `125.50` EUR, IBAN `DE89 3704 0044 0532 0130 00` and description `Invoice 2041`.
3. Record the transaction and reload. The invoice should still be at the top.
4. Sign out and sign in as `bob`. His six entries should be unchanged.

If either port is busy, copy [.env.example](.env.example) to `.env` and set `WEB_PORT=13000` and `BACKEND_PORT=18080` before starting. Use [localhost:13000](http://localhost:13000) for the app and port `18080` for direct API calls.

`docker compose down` keeps the data and the demo signing key in separate volumes. If you’re upgrading from the demo with a temporary key, sign in again once. Deleting the database volume erases the ledger.

## How requests reach the database

```mermaid
flowchart LR
    UI["Vue 3 in the browser"] -->|"/api"| Web["nginx · 3000"]
    Web --> API["Spring Boot · 8080"]
    Client["Postman or Swagger UI"] --> API
    API --> DB[("PostgreSQL 18")]
```

nginx serves the Vue build and forwards `/api` on the same origin. Spring Security checks the bearer token and its session. The [repository](backend/src/main/java/com/example/ledger/transaction/TransactionRepository.java) scopes each query to the account ID from the token. PostgreSQL stays on the Compose network.

The [design notes](DESIGN.md) cover the schema, how retries avoid duplicate entries, and why the end date works differently in the form and the API.

## Test the API

Import [the Postman collection](postman_collection.json) and run the folders in order against a disposable demo. Set `baseUrl` to the API address (default `http://localhost:8080`). Each run adds an entry to Alice’s ledger.

For individual requests, open [Swagger UI](http://localhost:8080/swagger-ui.html) ([OpenAPI 3.0 JSON](http://localhost:8080/v3/api-docs)). Call `POST /api/auth/login` with the demo credentials. Paste the returned `accessToken` into **Authorize**.

| Request | What to check |
| --- | --- |
| `POST /api/transactions` | The first write returns `201` and a `Location` header. An exact retry with the same `Idempotency-Key` returns `200` and the original ID. |
| `GET /api/transactions?currency=EUR&sortBy=amount&direction=asc` | Only EUR entries appear, smallest first. Omit `currency` to sort amounts within each currency. |
| `GET /api/transactions/{id}` | A missing ID and another account’s ID both return `404`. |

## Run the tests

[CI](.github/workflows/checks.yml) uses Java 21, Node.js 24, Docker and Chrome. The backend tests start PostgreSQL with Testcontainers. The browser suite builds a separate Compose stack and removes its own volumes when it finishes.

```sh
cd backend
./mvnw test
cd ../frontend
npm ci
npm run lint
npm test
npm run build
npm run test:e2e
```

On Windows use `.\mvnw.cmd test` for the Maven step. For frontend work, run `npm run dev` from `frontend` with the API running. Set `VITE_API_PROXY` if your API is somewhere other than `http://localhost:8080`.
