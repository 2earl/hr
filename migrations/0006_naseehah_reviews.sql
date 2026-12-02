-- WP-10: Naseehah Growth & Sincere Counsel Reviews (non-ranking, private, constructive)

CREATE TABLE IF NOT EXISTS naseehah_reviews (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL,
  period TEXT NOT NULL,
  quwwah_growth TEXT NOT NULL,
  amanah_stewardship TEXT NOT NULL,
  support_needed TEXT NOT NULL DEFAULT '',
  person_reflection TEXT NOT NULL DEFAULT '',
  acknowledged_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_naseehah_person ON naseehah_reviews(org_id, person_id, created_at DESC);
