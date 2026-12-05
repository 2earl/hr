-- WP-13: the person's own side of a Shura check-in, and finding a person by their login account.

ALTER TABLE shura_checkins ADD COLUMN person_org_kept_promises INTEGER
  CHECK (person_org_kept_promises IN (0, 1));
ALTER TABLE shura_checkins ADD COLUMN person_note TEXT NOT NULL DEFAULT '';
ALTER TABLE shura_checkins ADD COLUMN person_responded_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_people_org_user ON people(org_id, user_id);
