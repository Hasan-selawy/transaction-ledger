CREATE TABLE users (
    id            UUID         PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_users_username UNIQUE (username)
);

-- Append-only ledger: the API exposes no update or delete.
CREATE TABLE transactions (
    id               UUID           PRIMARY KEY,
    user_id          UUID           NOT NULL REFERENCES users (id),
    amount           NUMERIC(19, 4) NOT NULL,
    currency         VARCHAR(3)     NOT NULL,
    description      VARCHAR(140)   NOT NULL,
    counterparty_iban VARCHAR(34)   NOT NULL,
    idempotency_key  VARCHAR(64),
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CONSTRAINT ck_transactions_amount_positive CHECK (amount > 0),
    CONSTRAINT ck_transactions_currency_format CHECK (currency ~ '^[A-Z]{3}$'),
    CONSTRAINT ck_transactions_iban_format CHECK (counterparty_iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
    -- A retried POST with the same key must not create a second row.
    CONSTRAINT uq_transactions_user_idempotency_key UNIQUE (user_id, idempotency_key)
);

-- Two entries can share a timestamp. The ID fixes their order across pages.
CREATE INDEX idx_transactions_user_created_at ON transactions (user_id, created_at DESC, id DESC);

CREATE INDEX idx_transactions_user_amount ON transactions (user_id, amount, id);
