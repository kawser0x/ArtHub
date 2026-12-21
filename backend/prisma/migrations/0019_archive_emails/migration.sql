ALTER TABLE publication_emails
  ADD COLUMN event text NOT NULL DEFAULT 'published',
  DROP CONSTRAINT publication_emails_pkey,
  ADD PRIMARY KEY (artwork, recipient, event),
  ADD CHECK (event='published' OR (event='archived' AND recipient='artist'));
