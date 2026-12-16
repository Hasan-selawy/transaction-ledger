# Secure Ledger

A small ledger built with Vue, Spring Boot and PostgreSQL. Each person can record transactions and look through their own history. Once an entry is saved, it stays in the ledger.

## Run it

From the project root, run

```sh
docker compose up --build
```

Open [localhost:3000](http://localhost:3000). Sign in as `alice` or `bob` with `Password123!`.

On a fresh database, Alice has 64 entries and Bob has six. Try adding an invoice for Alice. Use `125.50` EUR, `DE89 3704 0044 0532 0130 00` and `Invoice 2041`. Reload the page, then switch to Bob. His six entries should be unchanged.

If the ports are busy, copy [.env.example](.env.example) to `.env` and set `WEB_PORT=13000` and `BACKEND_PORT=18080`. The [app](http://localhost:13000) and [API docs](http://localhost:18080/swagger-ui.html) will use those ports.

`docker compose down` keeps the database and the demo signing key.

## How it works

```mermaid
flowchart LR
    UI["Vue 3 in the browser"] -->|"/api"| Web["nginx · 3000"]
    Web --> API["Spring Boot · 8080"]
    Client["Postman or Swagger UI"] --> API
    API --> DB[("PostgreSQL 18")]
```

I wanted the page to survive a reload without saving a bearer token in local storage. The browser keeps a 15-minute JWT in memory and uses an HttpOnly refresh cookie to get a new one. After a `401`, it refreshes once and retries the request if the session still matches.

Spring reads the account ID from the token and passes it to the [repository](backend/src/main/java/com/hasan/ledger/transaction/TransactionRepository.java). If Bob asks for Alice’s invoice by ID, he gets the same `404` as he would for a missing invoice.

## Trade-offs and what I’d do next

- I kept a session row so sign-out takes effect immediately. That costs one database lookup per authenticated request. I’d measure that lookup before adding a cache.
- Tabs share a refresh cookie. If two tabs use the same cookie at once, the server treats the second request as reuse and ends the session. I’d coordinate refreshes across tabs if that became a frequent interruption.
- Numbered pages make it easy to jump around. If someone records a transaction while you’re paging, an entry can move to the next page. I’d switch to a cursor if that became common.
- Failed sign-ins are limited to five per username per minute. There’s no limit per IP address, because every browser request reaches the API from the same nginx container. That means someone could still try one common password against many usernames. In production I’d rate-limit by client IP at the proxy as well.
- Amounts sort within each currency. There’s no exchange-rate feed, so the ledger makes no claim about which of two payments in different currencies is worth more.

The [database diagram and design notes](DESIGN.md#database-design) explain how the four tables relate, [how to retry an unconfirmed save](DESIGN.md#retrying-a-save) and why the API sends amounts as strings.

## Try the API

Open [Swagger UI](http://localhost:8080/swagger-ui.html) or the [OpenAPI JSON](http://localhost:8080/v3/api-docs). In Swagger, call `POST /api/auth/login` and paste the returned `accessToken` into **Authorize**.

To check retries, send the same `POST /api/transactions` twice with the same `Idempotency-Key`. The first reply is `201`. The second is `200` with the original ID. Try `GET /api/transactions?currency=EUR&sortBy=amount&direction=asc` to see euro payments from smallest to largest.

The [Postman collection](postman_collection.json) runs in order against `baseUrl` (default `http://localhost:8080`). Run it on a throwaway demo because it adds an entry to Alice’s ledger.

## Tests

[CI](.github/workflows/checks.yml) uses Java 21, Node.js 24, Docker and Chrome. The API tests start PostgreSQL with Testcontainers. The browser tests create and remove their own Compose project.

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

On Windows, use `.\mvnw.cmd test`. For frontend development, run `npm run dev` from `frontend`. Set `VITE_API_PROXY` if the API runs somewhere other than `http://localhost:8080`.

## AI use

I used AI assistants to scaffold the app, implement and review changes, write tests and edit the documentation.

I reviewed and committed the changes in batches, so the history is grouped by stage rather than by individual edit.
