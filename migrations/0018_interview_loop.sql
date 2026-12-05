-- WP-42: structured, independent interviews. An opening names what it looks for (criteria); a
-- candidate has named interviewers; each review rates the criteria on evidence, and an
-- interviewer sees the others' reviews only after writing their own.
ALTER TABLE jobs ADD COLUMN criteria_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE candidate_feedback ADD COLUMN ratings_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS candidate_interviewers (
  org_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  assigned_by TEXT NOT NULL,
  assigned_at INTEGER NOT NULL,
  PRIMARY KEY (candidate_id, person_id)
);

CREATE INDEX IF NOT EXISTS idx_interviewers_person ON candidate_interviewers(org_id, person_id);
