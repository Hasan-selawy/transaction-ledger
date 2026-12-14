-- Demo history so the dashboard, paging and date filter have something to show.
-- Loaded only when db/demo is on the Flyway path (set LEDGER_DEMO_DATA= to turn it off).
-- All IBANs below pass the ISO 13616 mod-97 check.
INSERT INTO transactions (id, user_id, amount, currency, description, counterparty_iban, created_at)
SELECT gen_random_uuid(),
       '0b6a7c1e-1d2f-4a51-9a2e-6f1f0e3a1001',
       round((random() * 4900 + 25)::numeric, 2),
       (ARRAY['EUR', 'EUR', 'EUR', 'GBP', 'USD'])[1 + (n % 5)],
       (ARRAY['Office rent', 'Supplier invoice', 'Card settlement', 'Payroll batch',
              'Software licence', 'Consulting fee', 'Equipment lease', 'Tax payment'])[1 + (n % 8)],
       (ARRAY['MT84MALT011000012345MTLCAST001S', 'DE89370400440532013000', 'GB82WEST12345698765432',
              'FR1420041010050500013M02606', 'NL91ABNA0417164300', 'ES9121000418450200051332'])[1 + (n % 6)],
       now() - (n * interval '29 hours')
FROM generate_series(1, 64) AS n;

INSERT INTO transactions (id, user_id, amount, currency, description, counterparty_iban, created_at)
SELECT gen_random_uuid(),
       '0b6a7c1e-1d2f-4a51-9a2e-6f1f0e3a1002',
       round((random() * 900 + 10)::numeric, 2),
       'EUR',
       'Bob private payment ' || n,
       'BE68539007547034',
       now() - (n * interval '3 days')
FROM generate_series(1, 6) AS n;
