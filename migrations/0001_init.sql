-- 2earl/hr initial schema (multi-tenant by org_id, EU D1, GDPR & KVKK compliant)

CREATE TABLE IF NOT EXISTS orgs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  scim_enabled INTEGER NOT NULL DEFAULT 0,
  sso_enforced INTEGER NOT NULL DEFAULT 0,
  retention_days INTEGER NOT NULL DEFAULT 365,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS console_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sid TEXT,
  area TEXT NOT NULL CHECK (area IN ('tenant', 'staff')),
  org_id TEXT,
  aal2_at INTEGER,
  csrf_token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_console_sessions_user ON console_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_console_sessions_expires ON console_sessions(expires_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

-- 1. Recruiting & ATS
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  location TEXT NOT NULL,
  employment_type TEXT NOT NULL CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'intern')),
  remote_policy TEXT NOT NULL CHECK (remote_policy IN ('remote', 'hybrid', 'onsite')),
  description TEXT NOT NULL,
  requirements TEXT NOT NULL DEFAULT '',
  values_prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  hiring_manager_id TEXT,
  published_at INTEGER,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(org_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_jobs_org_status ON jobs(org_id, status);

CREATE TABLE IF NOT EXISTS candidates (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  linkedin_url TEXT,
  portfolio_url TEXT,
  meet_first_note TEXT NOT NULL DEFAULT '',
  answers_json TEXT NOT NULL DEFAULT '{}',
  stage TEXT NOT NULL DEFAULT 'applied' CHECK (stage IN ('applied', 'meet_first', 'interview', 'offer', 'hired', 'archived')),
  source TEXT NOT NULL DEFAULT 'careers',
  consent_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_candidates_org_job ON candidates(org_id, job_id, stage);
CREATE INDEX IF NOT EXISTS idx_candidates_email ON candidates(org_id, email);

CREATE TABLE IF NOT EXISTS candidate_feedback (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('applied', 'meet_first', 'interview', 'offer', 'hired', 'archived')),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  recommendation TEXT NOT NULL CHECK (recommendation IN ('strong_yes', 'yes', 'neutral', 'no', 'strong_no')),
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_candidate ON candidate_feedback(org_id, candidate_id);

-- 2. People Directory & Onboarding
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT,
  scim_external_id TEXT,
  scim_groups_json TEXT NOT NULL DEFAULT '[]',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  employment_type TEXT NOT NULL DEFAULT 'full_time' CHECK (employment_type IN ('full_time', 'part_time', 'contractor', 'intern')),
  manager_id TEXT,
  start_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'onboarding' CHECK (status IN ('onboarding', 'active', 'on_leave', 'offboarding', 'terminated')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(org_id, email)
);

CREATE INDEX IF NOT EXISTS idx_people_org_status ON people(org_id, status);
CREATE INDEX IF NOT EXISTS idx_people_user_id ON people(user_id);

CREATE TABLE IF NOT EXISTS onboarding_tasks (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'it', 'compliance', 'team')),
  assigned_to TEXT,
  due_date TEXT,
  completed_at INTEGER,
  completed_by TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_onboarding_person ON onboarding_tasks(org_id, person_id);

-- 3. Time Off & Leave Management
CREATE TABLE IF NOT EXISTS leave_policies (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  name TEXT NOT NULL,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual', 'sick', 'parental', 'unpaid', 'other')),
  annual_days REAL NOT NULL,
  requires_approval INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leave_policies_org ON leave_policies(org_id);

CREATE TABLE IF NOT EXISTS leave_balances (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL REFERENCES leave_policies(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  entitled_days REAL NOT NULL,
  used_days REAL NOT NULL DEFAULT 0,
  UNIQUE(person_id, policy_id, year)
);

CREATE INDEX IF NOT EXISTS idx_leave_balances_org ON leave_balances(org_id, person_id, year);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL REFERENCES leave_policies(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  days REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reason TEXT NOT NULL DEFAULT '',
  reviewer_id TEXT,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_org ON leave_requests(org_id, status);

-- 4. Audit & Compliance (immutable hash chain per org)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  at INTEGER NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('user', 'service_account', 'system', 'public')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  detail_json TEXT NOT NULL DEFAULT '{}',
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  UNIQUE(org_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_audit_org_at ON audit_logs(org_id, at DESC);
