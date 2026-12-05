-- WP-37: leaving with dignity — the last day, why (a category, never free text), and the tasks
-- that close the relationship well. WP-38: the person's choice about the daily email.
ALTER TABLE people ADD COLUMN end_date TEXT;
ALTER TABLE people ADD COLUMN leaving_reason TEXT
  CHECK (leaving_reason IS NULL OR leaving_reason IN
    ('resignation', 'end_of_contract', 'mutual_agreement', 'dismissal', 'retirement', 'other'));
ALTER TABLE people ADD COLUMN digest_opt_out INTEGER NOT NULL DEFAULT 0 CHECK (digest_opt_out IN (0, 1));

ALTER TABLE onboarding_tasks ADD COLUMN phase TEXT NOT NULL DEFAULT 'onboarding'
  CHECK (phase IN ('onboarding', 'offboarding'));

CREATE INDEX IF NOT EXISTS idx_people_end_date ON people(org_id, status, end_date);
