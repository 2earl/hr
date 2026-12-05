# Status — 2earl HR (`hr.2earl.com`)

**Last updated:** 2026-12-05

## Work Packages

| WP    | Title                                                    | Status | Notes                                                                  |
| :---- | :------------------------------------------------------- | :----- | :--------------------------------------------------------------------- |
| WP-01 | Repository, EU D1 Schema & CI/CD                         | `done` | Deployed at `https://hr.2earl.com` with EU D1 (`hr`).                  |
| WP-02 | 2earl Login OIDC/PKCE, IAM & AccountEvents               | `done` | PR `2earl/login#135` merged and deployed to `login.2earl.com`.         |
| WP-03 | Recruiting & ATS + Public Feeds + Meet First             | `done` | JSON/HTML feeds, Meet First apply, stages, feedback, hire, erasure.    |
| WP-04 | People Directory, Leave, Audit & `/app` Console          | `done` | Onboarding tasks, SCIM sync, leave, hash-chained audit, `/app`.        |
| WP-05 | Adab-First Candidate Stewardship (No-Ghosting SLA)       | `done` | Blind review, SLA overdue tracking, dignified TR/EN responses.         |
| WP-06 | Firasah & Non-Obvious Signal Engine (Person Acquisition) | `done` | Asymmetric prompts, markers, touchpoints, Shura mirror.                |
| WP-07 | Amanah Covenants, 30/60/90-Day Shura & Trust Continuity  | `done` | Mutual covenants, acknowledgements, 30/60/90-day Shura check-ins.      |
| WP-08 | Adl Leave Equity & Hijri/National Holiday Calendars      | `done` | Holiday calendars, TR/Eid seeding, equitable working-day count.        |
| WP-09 | `2earl.com/careers` Integration & Service Accounts       | `done` | SA binding management + public feed apply_url & careers_url.           |
| WP-10 | Naseehah Growth & Sincere Counsel Reviews                | `done` | Non-ranking, private Naseehah reviews + mutual person reflection.      |
| WP-11 | Halal Payroll & Zakat-Ready Summaries                    | `done` | Compensation terms, monthly payroll summary, zero riba/late fees.      |
| WP-12 | On-Premises / Self-Hosted Packaging                      | `done` | Pure domain barrel export, Node adapters, and SELF_HOSTING.md.         |
| WP-13 | Trust Ledger Privacy & Person Self-Service               | `done` | Ledger readers narrowed; person-only acts; `/me`; migration 0008.      |
| WP-14 | Exact Payroll                                            | `done` | Integer minor units (migration 0009); leave split across months.       |
| WP-26 | Careers Job Pages                                        | `done` | Per-opening page, JobPosting JSON-LD, canonical/OG, department filter. |
| WP-27 | People Import From CSV                                   | `done` | TR/EN headers, `;`/`,`, line-level reasons, managers by email.         |
| WP-28 | Promise Report (Söz karnesi)                             | `done` | Organization-level promise keeping over 90 days; no person scored.     |
| WP-29 | Private Calendar Link                                    | `done` | iCalendar feed, hashed secret (migration 0014), team leave by name.    |
| WP-30 | AI Foundation (Hikmat Assist)                            | `done` | Off by default; redaction; limits; counts only (migration 0015).       |
| WP-31 | Recruiting Drafts                                        | `done` | Posting draft, inclusive check, interview guide, candidate note.       |
| WP-32 | Ask HR and Counsel Help                                  | `done` | Own data only; Naseehah tone help.                                     |
| WP-33 | Payroll on the 30-Day Basis                              | `done` | Joiners, raises, unpaid leave in calendar days.                        |
| WP-34 | Email That Reaches People                                | `done` | Receipts, replies, leave requests and decisions by email.              |
| WP-35 | Forms Without JavaScript                                 | `done` | `POST /form` fallback for every API form.                              |
| WP-36 | Privacy Notice and Daily Upkeep                          | `done` | `/privacy`; cron erases expired applications and sessions.             |
| WP-37 | Leaving With Dignity                                     | `done` | Last day, leaving tasks, final pay + unused leave, certificate.        |
| WP-38 | The Weekday Email                                        | `done` | What each person owes today; opt-out on Kaydım (migration 0016).       |
| WP-39 | Full Organization Export                                 | `done` | `GET /v1/orgs/:org/export`, strong sign-in, audited.                   |
| WP-40 | Hiring Managers by Name                                  | `done` | Validated person; board and morning email.                             |
| WP-41 | Public Answer Track Record                               | `done` | Opt-in, ≥5 settled applications (migration 0017).                      |
| WP-42 | Structured, Independent Interviews                       | `done` | Criteria, named interviewers, hidden reviews (migration 0018).         |
| WP-43 | Written Offers                                           | `done` | Candidate accepts on a private link; hiring in one step (0019).        |
| WP-44 | Verified Setup, Any Name                                 | `done` | `/app/new`, code by email, "<name> · HR" in login (migration 0020).    |

## Notes for the next session

- **2026-12-05, WP-44:** setup was failing for "2earl HR team" because it is a login _team_ (`kind` ≠ `customer`), which login never enrols (`org_not_customer`). Setup now goes through `/app/new` → `POST /v1/onboarding/start` → `/app/new/verify` → `POST /v1/onboarding/:id/verify` (`src/routes/onboarding.ts`, `src/domain/onboarding.ts`, `src/org-setup.ts`). `POST /v1/orgs` stays for API integrations. Tests: `test/onboarding.test.ts`.
- **2026-12-05, visual review:** pages rendered with realistic data and screenshotted at desktop and phone widths. Fixed: Turkish letters dropped from job slugs ("kidemli-muhasebeci", not "k-demli-…"); the rail colour stopping mid-page; finished getting-started steps folding into one line; duplicate AI headings inside panels; the interviewer list's misleading tick; ISO dates on reviews and people; criteria spread showing only what was rated; direct hiring folded behind offers for admins; Kaydım led by leave (entitlements from the leave types before a balance exists, the request form open) with one note for an empty trust ledger; owed interview reviews on Today; job descriptions and offer promises rendered as paragraphs and lists; Settings listing only upcoming holidays.
- **2026-12-05, WP-43:** offers in `src/routes/offers.ts` (`/offers/:secret` page, `/v1/public/offers/:secret/accept|decline`), rules in `src/domain/offers.ts`, hiring shared in `src/hiring.ts` (also used by `/hire`). Tests: `test/offers.test.ts`.
- **2026-12-05, WP-42:** `jobs.criteria_json`, `candidate_feedback.ratings_json`, `candidate_interviewers`; rules in `src/domain/scorecard.ts`. Named interviewers may write reviews with only `hr:candidates.read`. Tests: `test/interview-loop.test.ts`.
- **2026-12-05, WP-40–41:** `hiring_manager_id` is validated against `people` on create and PATCH; the public track record is `src/promise.ts` (180 days, at least 5 settled) behind `orgs.publish_promises`. Tests: `test/public-promises.test.ts`.
- **2026-12-05, WP-37–39:** leaving (`POST`/`DELETE /people/:id/offboarding`, `/app/people/:id/certificate`, `src/domain/offboarding.ts`); the weekday email (`src/domain/digest.ts`, cron `17 6 * * 1-5`, `sendDailyDigests` in `src/upkeep.ts`); full export (`GET /v1/orgs/:org/export`). Tests: `test/leaving-digest.test.ts`.
- **2026-12-05, WP-33–36 (decisions in `docs/DECISIONS.md`):** payroll on the 30-day basis; email through Cloudflare Email Service (`MAILER`, noreply@2earl.com, as login); `/form` for script-free forms; `/privacy`; daily cron `17 3 * * *` (`src/upkeep.ts`). Tests: `test/payroll.test.ts`, `test/mail-and-forms.test.ts`.
- **2026-12-05, WP-30–32 (Hikmat Assist, `docs/AI.md`):** AI drafts only, off per organization until an admin turns it on (Settings, strong sign-in). Needs the `ANTHROPIC_API_KEY` secret on the `production` environment; deploys hand it to the Worker. The first-party Claude API processes in the USA (no EU inference option as of 2026-12): a GDPR/KVKK third-country transfer the privacy notice must name; Bedrock/Vertex EU is the route to EU-only processing. Tests: `test/ai.test.ts`.
- **2026-12-05, WP-26–29:** job pages per opening (`/careers/:org/:job`, JSON-LD `JobPosting`); CSV import on Ekip (`POST /v1/orgs/:org/people/import`, `src/domain/people-import.ts`); the promise report (`?tab=report`, `src/domain/promise-report.ts`, for `hr:org.admin` or `hr:people.write`); the private calendar link (`POST`/`DELETE /v1/orgs/:org/me/calendar-feed`, `GET /calendar/<secret>.ics`, `src/domain/ics.ts`, migration 0014). The team in the calendar is the person's manager, peers under the same manager and their reports — approved leave, names only. Tests: `test/people-import.test.ts`, `test/promise-report.test.ts`, `test/calendar.test.ts`, `test/product.test.ts`.
- **2026-12-05, WP-25 (from using the live site):** the organization chooser listed other apps' teams with a filled button on every row and no sign of which had HR; choosing gave no feedback for seconds; setup asked again for the name login already knew; an owner without an HR record of their own saw an empty "My record"; replies were sent without seeing their text; errors were one generic line. Now: chooser with role and HR state (other apps' teams hidden), pending state on every form, setup prefilled with a free careers address, a getting-started checklist on Today, "create my record", reply preview with a personal note, messages beside the field they concern, a note after each save, dates as people read them, names instead of account IDs, job editing, leave requested from the time-off page. Tests: `test/ux.test.ts`.
- **2026-12-05, WP-24:** the console is a workspace (`src/console/`): `layout.ts` (shell, page head, stats, panels, rows, the promise pair), `pages.ts` (Today, hiring, board, candidate, people, time off, settings, audit), `forms.ts`. The gap against the theme's principle 8 (forms needed the script) is closed by WP-35. Tests: `test/workspace.test.ts`.
- **2026-12-05, security review (`test/security.test.ts`):**
  - Console session IDs were the cookie's secret itself; only its SHA-256 is stored now (migration 0012 signs everyone out once).
  - A session took the organization named in `/auth/login?org=` when login's token had none; now only login's token decides.
  - Every member (login's default `hr:viewer`) could list everyone's leave, reasons and sick leave included; now approvers see all, others their own.
  - `POST /leave/balances` accepted another organization's person and leave type, and its conflict key could overwrite that organization's balance; leave requests accepted a foreign leave type. Both checked now.
  - Any `hr:leave.approve` holder decided anyone's leave; now the person's manager or a people steward.
  - Concurrent audit writes failed on `UNIQUE(org_id, seq)` after the action had happened; appends retry.
  - Pay, full exports, erasure, organization settings and API credentials need a strong sign-in (AAL2) in the last 12 hours; service accounts can't manage credentials.
  - Google Fonts sent every visitor's address to Google (GDPR; LG München I, 3 O 17493/20); the font is served from hr.2earl.com. HSTS, COOP, Permissions-Policy and a stricter CSP added.
  - Replies to candidates were stored but never reached them (there is no mail): each application now has a private status page (`/careers/status/<secret>`, only the hash stored, migration 0013) to read answers, withdraw or erase.
  - Hiring only from interview or offer; back-channel logout tokens must be recent and carry no nonce.

- **2026-12-05, sign-in fix outside the work packages:** "Sign in with 2earl Login" on the home page names no organization, so every sign-in from there ended on "This session isn’t tied to an organization". `/app` now asks login's `OrganizationDirectory.membershipsOf`: one organization opens directly, several get a chooser (`GET`/`POST /app/org`, session CSRF token, membership checked with `roleOf`), none get a link to make one in login; login unreachable → 503. The console header links to the chooser. Tests: `test/console.test.ts`.
- **2026-12-05, deploys:** every merge to `main` deploys by itself once `ci` passes (`deploy.yml`, `workflow_run`). A short-lived change (#2) made deploys manual-only; it was reverted the same day because merges then stopped reaching production. Approval before production comes from a required reviewer on the `production` environment, not from the workflow.
- **2026-12-05, WP-13:** before it, every organization member (login's default `hr:viewer` holds `hr:people.read`) could read anyone's private _Naseehah_ reviews and check-ins, export anyone's record, and acknowledge a covenant or write a reflection in someone else's name. Tests: `test/trust-ledger.test.ts`.
- **2026-12-05, WP-20–23:** person records accepted a manager from another organization (or the person themself) and the same login account on two records. Settled in WP-33 (calendar days; joiners and raises pro rata on the 30-day basis). Tests: `test/people-ops.test.ts`.
- **2026-12-05, WP-16–19:** before them, `/` was a sign-in card, `/careers/:slug` listed openings with no way to apply, any member could file or withdraw leave for anyone (`hr:viewer` holds `hr:leave.write`), and approvers could approve their own leave. Tests: `test/product.test.ts`.
- **2026-12-05, WP-15:** `/app` read the database with only a session cookie: every member saw every tab, the audit log included, and all text was English. Tests: `test/console.test.ts`.
- **2026-12-05, WP-14:** compensation was a floating-point `REAL`, and a leave crossing two months counted in full in both. Payroll summaries now also return `*_minor` amounts and `totals_minor_by_currency`. Not settled (needs the owner): unpaid leave is counted in working days but deducted at monthly/30 (calendar basis), so a five-day unpaid week deducts 5/30, not 7/30; joiners and mid-month raises get the whole month. Tests: `test/payroll.test.ts`.

- **2026-12-03, security fix outside the work packages (`POST /v1/orgs`):** setting an organization up in HR now asks login first. Before, any signed-in account could create the HR record for any organization ID with a name and slug of its choice, and a real owner's sign-up left HR switched off in login (the enrol call needed `hr:tenants.manage` and its failure was swallowed). Now: the caller must be the organization's owner or admin (login turns HR on through `OrganizationProvisioning.enrolSelfService`) or hold `hr:tenants.manage` (`Authorization.enrol`); nothing is kept when login refuses, has HR suspended or removed, or can't be asked (503). The `PROVISION` binding carries `props: { service: "hr" }`. Tests: `test/org-setup.test.ts`.

- All Phase 1–3 roadmap Work Packages (`WP-01`–`WP-12`) are `done` and deployed at `https://hr.2earl.com`.
- `2earl/login#135` is merged and deployed on `login.2earl.com`; live OIDC/PKCE redirect and `/auth/client.json` verified.
