BEGIN;
ALTER TABLE checkout_holds DROP CONSTRAINT checkout_holds_check,
  ADD COLUMN pack_size integer CHECK (pack_size IN (10,20,30)),
  ADD CONSTRAINT one_checkout_product CHECK (num_nonnulls(artwork,plan,pack_size)=1);
CREATE INDEX artist_paid_packs ON checkout_holds(buyer) WHERE pack_size IS NOT NULL AND status='paid';
ALTER TABLE payment_transactions ADD COLUMN pack_order uuid UNIQUE REFERENCES checkout_holds(id),
  ADD CHECK (purchase IS NULL OR pack_order IS NULL);

-- Older catalogues can predate the free limit. Do not charge new credits for that overage.
CREATE TABLE publication_overage (
  artist uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount > 0)
);
INSERT INTO publication_overage(artist,amount)
  SELECT artist,count(*)-5 FROM artworks GROUP BY artist HAVING count(*)>5;
COMMIT;
