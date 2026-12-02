-- WP-07: Amanah Covenants, 30/60/90-Day Shura & Trust Continuity

CREATE TABLE IF NOT EXISTS amanah_covenants (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  role_stewardship TEXT NOT NULL,
  working_norms TEXT NOT NULL,
  org_commitments TEXT NOT NULL,
  created_by TEXT NOT NULL,
  manager_acknowledged_at INTEGER,
  person_acknowledged_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_covenants_person ON amanah_covenants(org_id, person_id, created_at DESC);

CREATE TABLE IF NOT EXISTS shura_checkins (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  milestone TEXT NOT NULL CHECK (milestone IN ('day_30', 'day_60', 'day_90', 'periodic')),
  conducted_by TEXT NOT NULL,
  org_kept_promises INTEGER NOT NULL CHECK (org_kept_promises IN (0, 1)),
  person_stewardship_note TEXT NOT NULL DEFAULT '',
  blockers_removed_note TEXT NOT NULL DEFAULT '',
  naseehah_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_checkins_person ON shura_checkins(org_id, person_id, created_at DESC);
