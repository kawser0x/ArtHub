CREATE TABLE billing_emails (
  invoice text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('failed','recovered')),
  provider_id text NOT NULL,
  period_start timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt timestamptz DEFAULT now(),
  sent_at timestamptz,
  PRIMARY KEY (invoice, kind)
);
CREATE INDEX billing_emails_due ON billing_emails(next_attempt);
