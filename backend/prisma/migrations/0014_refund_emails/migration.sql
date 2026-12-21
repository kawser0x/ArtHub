-- The provider event key is a Stripe invoice ID or a successful refund ID.
ALTER TABLE billing_emails
  DROP CONSTRAINT billing_emails_kind_check,
  ALTER COLUMN provider_id DROP NOT NULL,
  ALTER COLUMN period_start DROP NOT NULL,
  ADD CONSTRAINT billing_emails_kind_check CHECK (
    (kind IN ('failed','recovered') AND provider_id IS NOT NULL AND period_start IS NOT NULL)
    OR (kind = 'refunded' AND provider_id IS NULL AND period_start IS NULL)
  );
