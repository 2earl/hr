-- WP-14: money in integer minor units (kuruş, cents, pence) instead of floating-point REAL.
-- Existing amounts had at most two decimals (the API rounded them), so ROUND(x * 100) is exact.

CREATE TABLE compensation_terms_new (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY', 'EUR', 'USD', 'GBP')),
  monthly_amount_minor INTEGER NOT NULL CHECK (monthly_amount_minor >= 0),
  payment_day INTEGER NOT NULL DEFAULT 1 CHECK (payment_day BETWEEN 1 AND 28),
  effective_from TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

INSERT INTO compensation_terms_new
  (id, org_id, person_id, currency, monthly_amount_minor, payment_day, effective_from, created_at)
SELECT id, org_id, person_id, currency, CAST(ROUND(monthly_amount * 100) AS INTEGER),
       payment_day, effective_from, created_at
FROM compensation_terms;

DROP TABLE compensation_terms;
ALTER TABLE compensation_terms_new RENAME TO compensation_terms;

CREATE INDEX IF NOT EXISTS idx_comp_terms_person ON compensation_terms(org_id, person_id, effective_from DESC);
