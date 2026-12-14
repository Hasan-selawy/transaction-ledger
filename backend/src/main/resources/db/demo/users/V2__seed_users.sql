-- The spec has no sign-up flow, so the reviewer accounts are seeded.
-- Both passwords are "Password123!" (BCrypt, cost 10).
INSERT INTO users (id, username, password_hash) VALUES
    ('0b6a7c1e-1d2f-4a51-9a2e-6f1f0e3a1001', 'alice', '$2a$10$uB6xBFMkU00rr8WIEDwOEOZOMzGkkRA5t15SNnRA7aHqhv73UUhRu'),
    ('0b6a7c1e-1d2f-4a51-9a2e-6f1f0e3a1002', 'bob',   '$2a$10$TzVNdlEbvYgJDPMzj7m7tuo4ZdczTkahSKOCPwjFYQFn6A6bJCo4q');
