CREATE TABLE checkout_holds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 buyer uuid NOT NULL REFERENCES users(id),
 artwork uuid REFERENCES artworks(id),
 plan text CHECK(plan IN ('pro','premium')),
 CHECK ((artwork IS NULL) <> (plan IS NULL)),
 request_key text NOT NULL,
 amount integer NOT NULL CHECK(amount>0),
 label text NOT NULL,
 session_id text UNIQUE,
 url text,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','expired')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT date_trunc('second',now())+interval '35 minutes',
 UNIQUE(buyer,request_key)
);
CREATE INDEX hold_art ON checkout_holds(artwork,status);
CREATE TABLE purchases (
 id uuid PRIMARY KEY REFERENCES checkout_holds(id),
 buyer uuid NOT NULL REFERENCES users(id),
 artwork uuid NOT NULL REFERENCES artworks(id),
 purchased_at timestamptz NOT NULL DEFAULT now(),
 reserved_at timestamptz NOT NULL
);
CREATE INDEX buyer_window ON purchases(buyer,reserved_at);
CREATE TABLE subscriptions (
 buyer uuid PRIMARY KEY REFERENCES users(id),
 customer text NOT NULL UNIQUE,
 provider_id text NOT NULL UNIQUE,
 plan text NOT NULL CHECK(plan IN ('pro','premium')),
 status text NOT NULL,
 period_end timestamptz NOT NULL,
 cancel_pending boolean NOT NULL DEFAULT false
);
CREATE TABLE payment_transactions (
 payment_id text PRIMARY KEY,
 buyer uuid NOT NULL REFERENCES users(id),
 purchase uuid UNIQUE REFERENCES purchases(id),
 amount integer NOT NULL CHECK(amount>0),
 currency text NOT NULL CHECK(currency='usd'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE processed_events (id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE subscriptions ADD COLUMN period_start timestamptz NOT NULL;
ALTER TABLE artworks ADD COLUMN is_print boolean NOT NULL DEFAULT false,
 ADD COLUMN sold_original boolean NOT NULL DEFAULT false,
 ADD COLUMN held integer NOT NULL DEFAULT 0;
UPDATE artworks SET is_print=true WHERE stock>1 OR lower(category) LIKE '%print%' OR seeded_sales>0;
ALTER TABLE artworks ADD CHECK(held>=0 AND held<=stock AND (is_print OR stock<=1) AND (NOT sold_original OR stock=0));
