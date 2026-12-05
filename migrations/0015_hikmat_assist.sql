-- Hikmat Assist (AI drafting): off until an organization admin turns it on. Only counts of use
-- are kept, never what was asked or answered.
ALTER TABLE orgs ADD COLUMN ai_enabled INTEGER NOT NULL DEFAULT 0 CHECK (ai_enabled IN (0, 1));
ALTER TABLE orgs ADD COLUMN ai_changed_at INTEGER;

CREATE TABLE IF NOT EXISTS ai_usage (
  org_id TEXT NOT NULL,
  month TEXT NOT NULL,
  feature TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (org_id, month, feature)
);
