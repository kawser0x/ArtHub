-- Only the latest verification link is valid. Keep legacy code fields separate.
ALTER TABLE users
  ADD COLUMN verification_digest TEXT,
  ADD COLUMN verification_expires_at TIMESTAMPTZ(6);
CREATE UNIQUE INDEX users_verification_digest_key ON users(verification_digest);
