CREATE TABLE admin_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor uuid NOT NULL REFERENCES users(id),
 action text NOT NULL CHECK(action IN ('role','archive')),
 target uuid NOT NULL,
 previous text NOT NULL,
 current_value text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_time ON admin_audit(created_at,id);
ALTER TABLE purchases ADD COLUMN category text;
UPDATE purchases p SET category=a.category FROM artworks a WHERE a.id=p.artwork;
ALTER TABLE purchases ALTER COLUMN category SET NOT NULL;
CREATE INDEX payment_time ON payment_transactions(created_at,payment_id);
