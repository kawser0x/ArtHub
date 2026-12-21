ALTER TABLE billing_emails
  DROP CONSTRAINT billing_emails_kind_check,
  ADD CONSTRAINT billing_emails_kind_check CHECK (
    (kind IN ('failed','recovered') AND provider_id IS NOT NULL AND period_start IS NOT NULL)
    OR (kind IN ('refunded','purchase','sale','pack') AND provider_id IS NULL AND period_start IS NULL)
  );
