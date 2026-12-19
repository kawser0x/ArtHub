ALTER TABLE checkout_holds DROP CONSTRAINT checkout_holds_status_check,
 ADD CHECK (status IN ('pending','paid','expired','refunded'));
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check,
 ADD CHECK (action IN ('role','archive','refund'));
CREATE TABLE artwork_refunds (
 purchase uuid PRIMARY KEY REFERENCES purchases(id),
 actor uuid NOT NULL REFERENCES users(id),
 request_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 stripe_id text UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed')),
 requested_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz
);
CREATE INDEX refund_status ON artwork_refunds(status);
