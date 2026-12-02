-- WP-05: Adab-First Candidate Stewardship (No-Ghosting SLA & Blind Review)

ALTER TABLE orgs ADD COLUMN response_sla_days INTEGER NOT NULL DEFAULT 7;
ALTER TABLE orgs ADD COLUMN blind_review_default INTEGER NOT NULL DEFAULT 0;

ALTER TABLE jobs ADD COLUMN blind_review INTEGER NOT NULL DEFAULT 0;

ALTER TABLE candidates ADD COLUMN last_responded_at INTEGER;
ALTER TABLE candidates ADD COLUMN sla_due_at INTEGER;
ALTER TABLE candidates ADD COLUMN closure_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_candidates_sla ON candidates(org_id, stage, sla_due_at);

CREATE TABLE IF NOT EXISTS candidate_messages (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('acknowledgement', 'status_update', 'meet_first_invite', 'dignified_closure')),
  lang TEXT NOT NULL CHECK (lang IN ('tr', 'en')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  sent_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_candidate_messages_cand ON candidate_messages(org_id, candidate_id, sent_at DESC);
