-- WP-29: a private calendar link per person (own leave, the team's approved leave by name only,
-- holidays). Only the SHA-256 of the link's secret is kept; making a new link replaces the old.
CREATE TABLE IF NOT EXISTS calendar_feeds (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL DEFAULT 'tr' CHECK (lang IN ('tr', 'en')),
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  UNIQUE (org_id, person_id)
);

CREATE INDEX IF NOT EXISTS idx_calendar_feeds_user ON calendar_feeds(user_id);
