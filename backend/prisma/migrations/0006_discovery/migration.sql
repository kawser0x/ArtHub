ALTER TABLE artworks ADD COLUMN removed_at timestamptz,
 ADD COLUMN seeded_sales integer NOT NULL DEFAULT 0 CHECK (seeded_sales >= 0);
CREATE INDEX active_catalog ON artworks(created_at DESC,id) WHERE removed_at IS NULL;
