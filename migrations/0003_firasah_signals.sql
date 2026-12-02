-- WP-06: Firasah & Non-Obvious Signal Engine ("Person Acquisition")

ALTER TABLE candidate_feedback ADD COLUMN credit_posture TEXT
  CHECK (credit_posture IN ('generous_we', 'balanced', 'self_centered'));
ALTER TABLE candidate_feedback ADD COLUMN blame_posture TEXT
  CHECK (blame_posture IN ('owns_mistakes', 'contextual', 'deflects'));
ALTER TABLE candidate_feedback ADD COLUMN correction_response TEXT
  CHECK (correction_response IN ('truth_seeking', 'defensive', 'sycophantic'));
ALTER TABLE candidate_feedback ADD COLUMN ghiba_restraint TEXT
  CHECK (ghiba_restraint IN ('fair_and_dignified', 'mild_venting', 'backbiting'));

CREATE TABLE IF NOT EXISTS firasah_touchpoints (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  observer_id TEXT NOT NULL,
  context TEXT NOT NULL CHECK (context IN ('coordinator', 'scheduling', 'async_commitment', 'interview', 'offer_discussion')),
  promise_kept INTEGER,
  adab_signal TEXT NOT NULL CHECK (adab_signal IN ('humble_respectful', 'neutral', 'dismissive_entitled')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_firasah_touchpoints_cand ON firasah_touchpoints(org_id, candidate_id, created_at DESC);
