CREATE TABLE "jwks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "public_key" TEXT NOT NULL,
  "private_key" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6),
  "alg" TEXT,
  "crv" TEXT
);
