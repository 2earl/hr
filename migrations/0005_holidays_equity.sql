-- WP-08: Adl Leave Equity & Hijri/National Holiday Calendars

CREATE TABLE IF NOT EXISTS org_holidays (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('religious_eid', 'national', 'company')),
  created_at INTEGER NOT NULL,
  UNIQUE(org_id, date)
);

CREATE INDEX IF NOT EXISTS idx_org_holidays_org_date ON org_holidays(org_id, date);

ALTER TABLE leave_requests ADD COLUMN is_compassionate INTEGER NOT NULL DEFAULT 0;
