ALTER TABLE subscriptions ADD COLUMN last_paid_plan text CHECK (last_paid_plan IN ('pro','premium'));
UPDATE subscriptions SET last_paid_plan=plan WHERE status IN ('active','past_due','unpaid');

ALTER TABLE billing_emails
  ADD COLUMN plan_name text CHECK (plan_name IN ('pro','premium')),
  ADD COLUMN effective_at timestamptz,
  DROP CONSTRAINT billing_emails_kind_check,
  ADD CONSTRAINT billing_emails_kind_check CHECK (
    (kind IN ('failed','recovered') AND provider_id IS NOT NULL AND period_start IS NOT NULL)
    OR (kind IN ('upgraded','renewed','cancel_scheduled','canceled') AND provider_id IS NOT NULL
        AND period_start IS NOT NULL AND plan_name IS NOT NULL AND effective_at IS NOT NULL)
    OR (kind IN ('refunded','purchase','sale','pack') AND provider_id IS NULL AND period_start IS NULL)
  );
