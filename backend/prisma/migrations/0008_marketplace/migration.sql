CREATE TABLE comment_cleanup (
 artwork uuid PRIMARY KEY REFERENCES artworks(id),
 queued_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION queue_comment_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO comment_cleanup(artwork) VALUES(NEW.id) ON CONFLICT DO NOTHING;
 RETURN NEW;
END;
$$;
CREATE TRIGGER archive_comments AFTER UPDATE OF removed_at ON artworks
 FOR EACH ROW WHEN (OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL)
 EXECUTE FUNCTION queue_comment_cleanup();

ALTER TABLE purchases ADD COLUMN artist uuid REFERENCES users(id), ADD COLUMN image_url text;
UPDATE purchases p SET artist=a.artist,image_url=a.image_url FROM artworks a WHERE a.id=p.artwork;
ALTER TABLE purchases ALTER COLUMN artist SET NOT NULL, ALTER COLUMN image_url SET NOT NULL;
CREATE INDEX purchases_artist ON purchases(artist,purchased_at);
