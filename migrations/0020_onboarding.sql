-- WP-44: setting HR up with a verified email. A setup waits for a six-digit code sent to the
-- address given (only its hash is kept); the verified address becomes the organization's HR
-- contact, used as reply-to on email to candidates.
CREATE TABLE IF NOT EXISTS org_setups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('new', 'existing')),
  org_id TEXT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sends INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL,
  completed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_org_setups_user ON org_setups(user_id, created_at);

ALTER TABLE orgs ADD COLUMN contact_email TEXT;
ALTER TABLE orgs ADD COLUMN contact_verified_at INTEGER;
