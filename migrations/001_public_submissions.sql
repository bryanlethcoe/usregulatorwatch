-- Public desk submissions for tips, corrections, and sponsor inquiries.
-- No accounts. Reply emails are stored for editor follow-up and are never published.

CREATE TABLE IF NOT EXISTS public_submissions (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('tip', 'correction', 'sponsor')),
  record_id TEXT,
  agency TEXT,
  source_id TEXT,
  subject TEXT,
  organization TEXT,
  message TEXT NOT NULL,
  reply_email TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_submissions_created
  ON public_submissions (created_at DESC);
