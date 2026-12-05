-- WP-43: written offers a candidate accepts or declines themselves. Only the hash of the offer
-- link's secret is kept. Accepting creates the person's record, pay terms and onboarding.
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  job_title TEXT NOT NULL,
  employment_type TEXT NOT NULL CHECK (employment_type IN ('full_time', 'part_time', 'contractor', 'intern')),
  start_date TEXT NOT NULL,
  currency TEXT NOT NULL,
  monthly_amount_minor INTEGER NOT NULL CHECK (monthly_amount_minor >= 0),
  payment_day INTEGER NOT NULL CHECK (payment_day BETWEEN 1 AND 28),
  promises TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'accepted', 'declined', 'withdrawn', 'expired')),
  expires_on TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  person_id TEXT,
  created_by TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  responded_at INTEGER,
  decline_note TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_offers_candidate ON offers(org_id, candidate_id);
CREATE INDEX IF NOT EXISTS idx_offers_open ON offers(status, expires_on);
