# Ledger design notes

## What happens if the response gets lost?

Alice records an invoice and loses her connection just after PostgreSQL commits. Her browser can’t tell whether the write succeeded. The [entry form](frontend/src/components/NewTransactionDrawer.vue) locks the details and keeps the original key so she can retry safely.

```mermaid
sequenceDiagram
    participant UI as Alice’s browser
    participant API as Spring Boot
    participant DB as PostgreSQL
    UI->>API: POST invoice with key K
    API->>DB: Insert for Alice with key K
    DB-->>API: Saved as entry A
    API--xUI: 201 Created (response lost)
    UI->>API: Retry invoice with key K
    API->>DB: Find Alice’s entry for K
    DB-->>API: Entry A
    API-->>UI: 200 OK, same entry
```

The [service](backend/src/main/java/com/example/ledger/transaction/TransactionService.java) compares the amount, currency, trimmed description and normalized IBAN. Different details under the same key return `409`. If two requests arrive together, the unique constraint lets one insert succeed. The other request reads the saved row after its insert rolls back.

API clients can omit the key. Each such POST creates a separate entry. Reloading the page discards the in-memory key, so check history before submitting again.

## Who owns an entry?

```mermaid
erDiagram
    users ||--o{ transactions : records
    users ||--o{ ledger_sessions : opens
    users {
        uuid id PK
        varchar username UK
        varchar password_hash
        timestamptz created_at
    }
    transactions {
        uuid id PK
        uuid user_id FK
        numeric amount
        varchar currency
        varchar description
        varchar counterparty_iban
        varchar idempotency_key
        timestamptz created_at
    }
    ledger_sessions {
        uuid id PK
        uuid user_id FK
        uuid refresh_id
        timestamptz last_renewed
        timestamptz expires_at
    }
```

The [migrations](backend/src/main/resources/db/migration) put the unique constraint on `(user_id, idempotency_key)`. Bob can use the same key as Alice. In Compose, Flyway runs as the database owner. The application role only has `SELECT` and `INSERT` on `transactions`.

Pinia tracks the current session. The access token stays in memory for up to 15 minutes. A reload uses an HttpOnly refresh cookie. Each successful refresh replaces `refresh_id` and keeps the original eight-hour deadline. After 30 minutes without renewal the session expires. Sign-out removes the session row, so an outstanding access token stops working too.

## Reading a statement

Selecting 8 March 2026 in New York covers a 23-hour day. The [date filter](frontend/src/lib/historyQuery.ts) sends `from=2026-03-08T05:00:00Z` and `to=2026-03-09T04:00:00Z`. The query includes the start and excludes the end. An entry at the second midnight belongs to the next day.

The default index starts with `user_id`, then `created_at DESC, id DESC`. The ID breaks ties when timestamps match. Amount sorting uses `(user_id, amount, id)`. Offset paging makes numbered links easy, but an insert can shift rows between page requests.

PostgreSQL stores `NUMERIC(19,4)`. The API uses `BigDecimal` and sends strings such as `"125.50"`. It accepts `125.5000` EUR and rejects `125.501` EUR with a field error (`422`). The browser preserves the returned decimal places.

The green bands group rows in pairs so you can follow a reference across to its amount. Below 1024 px, a sort menu replaces the column buttons. On phones the amount sits beside the date, leaving the full width for the reference and IBAN.

## Running outside the demo

Compose binds HTTP to loopback. Each backend restart signs users out unless you set `LEDGER_JWT_SECRET`. For a deployment, use HTTPS, `LEDGER_COOKIE_SECURE=true`, a private signing key of at least 32 random bytes and separate database credentials. Set `LEDGER_CORS_ORIGINS` to trusted origins. Keep the API behind the proxy so direct callers can’t bypass its login rate limit.

On a fresh volume, `LEDGER_DEMO_DATA=` skips both demo users and entries. Provision users separately and remove the demo login hints before deployment. Changing the setting leaves existing rows intact.
