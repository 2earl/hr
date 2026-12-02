# Roadmap — 2earl HR (`hr.2earl.com`)

Each Work Package (WP) is scoped, dependency-ordered, and verified by automated tests.

---

## Phase 1: Ecosystem Foundation & Core SaaS MVP

- **WP-01: Repository, EU D1 Schema & CI/CD** (`done`)
  - `package.json`, `wrangler.jsonc`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `migrations/0001_init.sql`, `infra/main.tf`, `.github/workflows/{ci,deploy,infra}.yml`.
- **WP-02: 2earl Login OIDC/PKCE, IAM & AccountEvents** (`done`)
  - OAuth 2.1 + PKCE S256 (`/auth/*`), Bearer/DPoP validation, `Authorization` (`explain` + `checkIam`), `AccountEvents` (`deleteUser`, `exportUser`, `deleteOrganization`), and registration PR in `2earl/login` (`2earl/login#135`).
- **WP-03: Recruiting & ATS + Public Feeds + Meet First** (`done`)
  - Job CRUD & publishing, CORS JSON feed (`/v1/public/orgs/:orgKey/jobs`), HTML careers page (`/careers/:orgKey`), "Meet first" application with KVKK/GDPR consent, pipeline stages, structured feedback, candidate-to-person hire, and erasure.
- **WP-04: People Directory, Leave Management, Audit & `/app` Console** (`done`)
  - People directory + automatic onboarding checklists + SCIM sync, leave policies/balances/requests/approvals/cancellation, immutable SHA-256 hash-chained audit logs, retention purge, and `/app` workspace UI.

---

## Phase 2: Adab & Akhlaq HR Workflows (Next)

- **WP-05: Adab-First Candidate Stewardship (No-Ghosting SLA)** (`planned`, depends on: `WP-03`)
  - Files: `migrations/0002_adab_stewardship.sql`, `src/domain/recruiting.ts`, `src/routes/jobs.ts`, `src/i18n.ts`, `test/recruiting.test.ts`
  - Acceptance criteria:
    - Track `last_responded_at` and `sla_due_at` on active candidates so no applicant sits unacknowledged past the org's response SLA (default 7 days).
    - Dignified, bilingual (TR/EN) status & closure message templates (never generic cold boilerplate).
    - Optional "blind review" mode hiding candidate name/email during initial _Meet First_ screening to uphold _Al-Adl_ (fairness).
- **WP-06: Amanah Covenants & 30/60/90-Day Shura Check-ins** (`planned`, depends on: `WP-04`)
  - Files: `migrations/0003_covenants_shura.sql`, `src/domain/people.ts`, `src/routes/people.ts`, `test/people-leave-audit.test.ts`
  - Acceptance criteria:
    - Mutual role covenant (_'aqd_ summary: responsibilities, working norms, expectations) acknowledged by both manager and team member.
    - Structured 30/60/90-day onboarding _shura_ check-ins focused on support and removing blockers.
- **WP-07: Adl Leave Equity & Hijri/National Holiday Calendars** (`planned`, depends on: `WP-04`)
  - Files: `src/domain/holidays.ts`, `src/routes/leave.ts`, `test/people-leave-audit.test.ts`
  - Acceptance criteria:
    - Org-configurable holiday calendars supporting Eid al-Fitr (_Ramazan Bayramı_), Eid al-Adha (_Kurban Bayramı_), and Turkish/EU public holidays so leave day calculations never penalize religious or national holidays.
    - Dedicated compassionate/family/bereavement leave category with expedited approval.
- **WP-08: `2earl.com/careers` Live Integration & Service Accounts** (`planned`, depends on: `WP-02, WP-03`)
  - Files: `src/routes/public.ts`, `src/routes/org.ts`, `test/auth-iam.test.ts`
  - Acceptance criteria:
    - `2earl.com/careers` consumes `https://hr.2earl.com/v1/public/orgs/2earl/jobs` cleanly.
    - Org admins can manage HR API service accounts via `login`'s `SA` (`ServiceAccounts`) Service Binding.

---

## Phase 3: Ihsan, Naseehah & Portability

- **WP-09: Naseehah Growth & Sincere Counsel Reviews** (`planned`, depends on: `WP-06`)
  - Non-ranking, private, constructive growth conversations focused on _quwwah_ (craft) and _amanah_ (stewardship).
- **WP-10: Halal Payroll & Zakat-Ready Summaries** (`planned`, depends on: `WP-07`)
  - Exportable monthly attendance, leave, and contractor invoice summaries with zero _riba_/late-fee mechanics.
- **WP-11: On-Premises / Self-Hosted Packaging** (`planned`, depends on: `WP-01..WP-08`)
  - Adapter layer allowing `src/domain/**` to run outside Cloudflare Workers for institutions requiring on-premises hosting.
