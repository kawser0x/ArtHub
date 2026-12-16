BEGIN;

-- Run with the old API stopped and a rehearsed backup available.
-- The prototype used a different scrypt representation. A null credential
-- password requires inbox recovery and is never accepted during sign-in.
INSERT INTO accounts (user_id, provider_id, account_id, password)
SELECT u.id, 'credential', u.id::text, NULL
FROM users u
WHERE u.password_hash IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = u.id);

-- Keep verified_at as historical evidence. The boolean copied in 0002
-- remains authoritative for both migrated and native Better Auth users.
ALTER TABLE users
  DROP COLUMN password_hash,
  DROP COLUMN code_hash,
  DROP COLUMN expires;

COMMIT;
