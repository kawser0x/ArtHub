CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL,
 name text NOT NULL,
 role text NOT NULL CHECK(role IN ('buyer','artist','admin')),
 password_hash text NOT NULL,
 verified_at timestamptz,
 code_hash text UNIQUE,
 expires timestamptz
);
CREATE TABLE IF NOT EXISTS artworks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 artist uuid NOT NULL REFERENCES users,
 title text NOT NULL,
 category text NOT NULL,
 description text NOT NULL,
 image_url text NOT NULL,
 price_cents integer NOT NULL CHECK(price_cents>0),
 stock integer NOT NULL CHECK(stock>=0),
 created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS artist_idx ON artworks(artist);
CREATE TABLE IF NOT EXISTS favorites (
 buyer uuid REFERENCES users,
 artwork uuid REFERENCES artworks ON DELETE CASCADE,
 PRIMARY KEY(buyer,artwork)
);
