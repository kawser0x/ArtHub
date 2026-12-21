CREATE TABLE publication_emails (
  artwork uuid NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  recipient text NOT NULL CHECK (recipient IN ('artist','admin')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt timestamptz DEFAULT now(),
  sent_at timestamptz,
  PRIMARY KEY (artwork, recipient)
);
CREATE INDEX publication_emails_due ON publication_emails(next_attempt);
