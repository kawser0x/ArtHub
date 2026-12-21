ALTER TABLE users
  ADD COLUMN verification_code_digest text,
  ADD COLUMN verification_attempts integer NOT NULL DEFAULT 0;
