-- WP-11: Halal Payroll & Zakat-Ready Summaries (transparent, zero riba/late-fee)

CREATE TABLE IF NOT EXISTS compensation_terms (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY', 'EUR', 'USD', 'GBP')),
  monthly_amount REAL NOT NULL CHECK (monthly_amount >= 0),
  payment_day INTEGER NOT NULL DEFAULT 1 CHECK (payment_day BETWEEN 1 AND 28),
  effective_from TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comp_terms_person ON compensation_terms(org_id, person_id, effective_from DESC);
