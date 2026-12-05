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
- **WP-06: Firasah & Non-Obvious Signal Engine ("Person Acquisition")** (`planned`, depends on: `WP-03, WP-05`)
  - Files: `migrations/0003_firasah_signals.sql`, `src/domain/firasah.ts`, `src/routes/jobs.ts`, `test/recruiting.test.ts`
  - Acceptance criteria:
    - Asymmetric dilemma prompt library (_Unwatched Flaw_, _Ghiba Restraint_, _Underspecified Brief_, _Gentle Correction_) configurable per job without exposing discernment hypotheses to candidates.
    - Structured human-tagged behavioral markers on `candidate_feedback` (`credit_posture`, `blame_posture`, `correction_response`, `ghiba_restraint`) and coordinator/admin _Adab Touchpoint Notes_.
    - Cross-stage consistency mirror comparing `meet_first_note`, interview observations, and offer-stage interactions for human _shura_ synthesis (zero auto-rejection).
- **WP-07: Amanah Covenants, 30/60/90-Day Shura & Trust Continuity** (`planned`, depends on: `WP-04`)
  - Files: `migrations/0004_covenants_shura.sql`, `src/domain/people.ts`, `src/routes/people.ts`, `test/people-leave-audit.test.ts`
  - Acceptance criteria:
    - Mutual role covenant (_'aqd_ summary: responsibilities, working norms, expectations) acknowledged by both manager and team member.
    - Bidirectional 30/60/90-day _shura_ check-ins tracking kept promises and organizational trust continuity.
- **WP-08: Adl Leave Equity & Hijri/National Holiday Calendars** (`planned`, depends on: `WP-04`)
  - Files: `src/domain/holidays.ts`, `src/routes/leave.ts`, `test/people-leave-audit.test.ts`
  - Acceptance criteria:
    - Org-configurable holiday calendars supporting Eid al-Fitr (_Ramazan Bayramı_), Eid al-Adha (_Kurban Bayramı_), and Turkish/EU public holidays so leave day calculations never penalize religious or national holidays.
    - Dedicated compassionate/family/bereavement leave category with expedited approval.
- **WP-09: `2earl.com/careers` Live Integration & Service Accounts** (`planned`, depends on: `WP-02, WP-03`)
  - Files: `src/routes/public.ts`, `src/routes/org.ts`, `test/auth-iam.test.ts`
  - Acceptance criteria:
    - `2earl.com/careers` consumes `https://hr.2earl.com/v1/public/orgs/2earl/jobs` cleanly.
    - Org admins can manage HR API service accounts via `login`'s `SA` (`ServiceAccounts`) Service Binding.

---

## Phase 3: Ihsan, Naseehah & Portability

- **WP-10: Naseehah Growth & Sincere Counsel Reviews** (`planned`, depends on: `WP-07`)
  - Non-ranking, private, constructive growth conversations focused on _quwwah_ (craft) and _amanah_ (stewardship).
- **WP-11: Halal Payroll & Zakat-Ready Summaries** (`planned`, depends on: `WP-08`)
  - Exportable monthly attendance, leave, and contractor invoice summaries with zero _riba_/late-fee mechanics.
- **WP-12: On-Premises / Self-Hosted Packaging** (`planned`, depends on: `WP-01..WP-09`)
  - Adapter layer allowing `src/domain/**` to run outside Cloudflare Workers for institutions requiring on-premises hosting.

---

## Phase 4: Trust & Exactness (after review of Phases 2–3)

A review on 2026-12-05 found that the Phase 2–3 features worked but were reachable too widely and computed money loosely.

- **WP-13: Trust Ledger Privacy & Person Self-Service** (`done`, depends on: `WP-07, WP-10`)
  - Covenants, check-ins and _Naseehah_ reviews readable only by the person, their manager (covenants, check-ins) or the review's author, and people stewards; `hr:viewer` (every member by default) no longer opens them.
  - Only the person acknowledges, reflects or answers as the person; the organization's side of a covenant is acknowledged by the manager or a steward, never by the person; no one records a ledger entry about themself.
  - `/v1/orgs/:orgId/me` (own record, ledger, leave balances), `/me/export`, and the person's own side of each Shura check-in (`person_org_kept_promises`, `person_note`).
  - The steward export requires `hr:people.write` and includes the whole ledger and compensation terms.
- **WP-14: Exact Payroll** (`done`, depends on: `WP-11`)
  - Money stored and computed in integer minor units (migration 0009); `monthly_amount_minor` accepted alongside `monthly_amount` (at most two decimals).
  - Leave crossing a month boundary counts only its working days inside the month (weekends and organization holidays excluded), never more than approved; real month lengths.
  - Open questions for the owner: unpaid leave is deducted per working day at a thirtieth of the month (calendar basis), and joiners and mid-month raises are paid the whole month.
- **WP-15: Console Authorization, Turkish-First Console & "My Record"** (`done`, depends on: `WP-13`)
  - `/app` asked login nothing: any signed-in member saw every tab, the audit log included. Each tab now needs its permission (`hr:jobs.read`, `hr:people.read`, `hr:leave.read`, `hr:audit.read`), membership is checked, and login being unreachable shows nothing (503).
  - All console text goes through `src/i18n.ts` (Turkish default, English with `?lang=en`); status codes are shown as words.
  - "Kaydım / My record": the person's covenants, check-ins, Naseehah reviews and leave entitlements, with forms to accept, answer and reflect (posted to `/v1/orgs/:orgId/me/*` by `/app/console.js` with the session's CSRF token), and a download of all their data.

## Phase 5: A Usable Product (2026-12-05)

hr.2earl.com was a sign-in card; the careers page had no form; the console could only list.

- **WP-16: Public Home Page** (`done`) — Turkish-first product page at `/` (English with `?lang=en`): promises (no surveillance, people decide, no ghosting, data portability), features, how to start, contact. Signed-in visitors go to the console.
- **WP-17: Careers Application Form** (`done`) — each published opening on `/careers/:slug` has an application form (Meet First note, consent) posting to the public apply API; the organization's response deadline is stated; applications limited to 5 an hour per address and organization (`rate_limits`, hashed keys).
- **WP-18: Organization Setup & Console Management** (`done`) — setting HR up from the console (login still decides who may); Turkish holiday calendar seeded at setup; jobs: create, publish, close, reopen; candidates per opening with overdue first, blind review, stage moves and courteous TR/EN replies; people: add; leave: leave types, approve/reject, holiday seeding; sign-out and language switch. Shared `/assets/forms.js` (no inline script).
- **WP-19: Leave Integrity** (`done`) — `hr:leave.write` files and withdraws only one's own leave (others need `hr:leave.approve`); no one decides their own leave; the person requests and withdraws leave from "My record".

## Phase 6: People Operations (2026-12-05)

- **WP-20: Calendar & Leave Defaults** (`done`) — Turkey's 2027 Eid and public holidays (Diyanet calendar) added; every organization starts with a 14-day annual leave type (İş Kanunu md. 53 minimum). Migration 0010 adds both to organizations already in HR (holidays idempotent; leave type only where none exists).
- **WP-21: Person Page** (`done`) — `/app?tab=people&person=…`: profile and edit (manager must be in the organization and not the person; one login account per person, link changes audited), onboarding tasks (now Turkish; migration 0011 rewrites the old English defaults), the trust ledger by the WP-13 rules with forms to write covenants, check-ins and Naseehah and to accept a covenant for the organization, and pay for organization admins. The people tab lists 30/60/90-day check-ins owed (to stewards for everyone, to managers for their reports).
- **WP-22: Payroll Page & CSV** (`done`) — `/app?tab=payroll` (`hr:org.admin`): month picker, per-person table, totals per currency; `GET /v1/orgs/:orgId/payroll/summary.csv` for the accountant (cells guarded against spreadsheet formula injection).
- **WP-23: Candidate Review in the Console** (`done`) — per candidate: reviews (score, recommendation, notes, optional Firasah observations shown only to reviewers), touchpoint notes, and a confirmation before a kind decline closes an application.

## Phase 7: The Workspace (2026-12-05)

- **WP-24: Console Redesign** (`done`) — after the 2earl dashboard layout (rail, top bar, page head, stats, cards with a head, rows), informed by how HiBob, Personio and Teamtailor-style tools place work (a home of things to do, who is away, a pipeline board, a team calendar), with HR's own signature: the promise pair (both sides of a mutual promise side by side).
  - **Bugün / Today** (default): what waits for the reader (their reports' leave, check-ins owed, candidates whose answer is due or late, their own covenant, check-in and counsel), and _what the organization owes_: counts that score no one (candidates awaiting an answer, check-ins owed, covenants the organization hasn't accepted, leave awaiting a decision); who is away today (names only), new joiners.
  - **İşe alım / Hiring**: openings with a per-stage funnel and late answers; a board per opening; a candidate page with the application, everything written to them, reviews, the Shura mirror (observations counted, never scored), touchpoints, stage moves, hire (interview or offer only) and erasure (outlined, asked twice, strong sign-in).
  - **Ekip / People**: grouped by department, searchable, check-ins owed first.
  - **İzin / Time off**: a month calendar (others see who is away, never why or what kind) and the leave this person decides.
  - **Ayarlar / Settings** and **Denetim / Audit** (chain verified on the page).
- **WP-25: UX Pass From Live Use** (`done`) — chooser (roles, HR state, other apps' teams hidden), prefilled setup with a free careers address, getting-started checklist, "create my record", reply preview with a personal note, field-level error messages from API codes (`uiMessages`), pending state and a note after saving, localized dates, names instead of IDs, job editing, leave from the time-off page, skip link.

## Phase 8: Reach and Accountability (2026-12-05)

- **WP-26: Careers Job Pages** (`done`) — every opening has its own page (`/careers/:org/:job`) with the apply form, schema.org `JobPosting` JSON-LD, a canonical address and Open Graph tags, so job boards and search engines can list it; the list filters by department.
- **WP-27: Bring the Team From a Spreadsheet** (`done`) — CSV import on Ekip (people stewards): Turkish or English headers, comma or semicolon, `dd.mm.yyyy` dates, up to 500 rows; existing emails skipped, managers matched by email after the import, every refused line named with its reason.
- **WP-28: Söz karnesi / Promise Report** (`done`) — how well the organization kept its promises over 90 days: candidates answered within the SLA and the median time to a first answer, closures told in writing, 30/60/90-day check-ins held within a week, what people themselves said about promises kept, covenants accepted by both sides, leave decided within 3 days. Organization-level only: no person is named, ranked or scored.
- **WP-29: Private Calendar Link** (`done`) — from Kaydım, an iCalendar link for Google Calendar, Outlook or Apple Calendar: own leave (pending marked tentative), the team's approved leave (manager, peers, reports; name only, never why) and holidays. Only the secret's hash is kept; a new link replaces the old; it stops when the record is unlinked from the account, the account is deleted or the organization leaves.

## Phase 9: Hikmat Assist (2026-12-05)

- **WP-30: AI Foundation** (`done`) — Claude client (`src/ai/claude.ts`), pure prompts and redaction (`src/domain/ai.ts`), off-by-default organization switch with strong sign-in and audit, per-organization and per-member limits, usage counts only (migration 0015), key from the `production` environment secret.
- **WP-31: Recruiting Drafts** (`done`) — posting drafts, inclusive language check, structured interview guides, personal notes for replies to candidates (name, contact details and application never sent).
- **WP-32: Ask HR and Counsel Help** (`done`) — answers from the organization's arrangements and the asker's own leave and onboarding; Naseehah drafts made specific, kind and label-free.

## Phase 10: Closing the Gaps (2026-12-05)

- **WP-33: Payroll on the 30-Day Basis** (`done`) — full month 30 days; joiners paid the calendar days to the month's end; unpaid leave in calendar days (SGK eksik gün); raises from their effective day. See `docs/DECISIONS.md`.
- **WP-34: Email That Reaches People** (`done`) — Cloudflare Email Service from noreply@2earl.com: the candidate's receipt with their status link, every reply, the manager on a leave request, the person on the decision.
- **WP-35: Forms Without JavaScript** (`done`) — every API form also posts to `/form`, which rebuilds the JSON request, asks the same API (CSRF and permissions unchanged), asks first where the script would, and answers with a note, a link or a draft.
- **WP-36: Privacy Notice and Daily Upkeep** (`done`) — `/privacy` (KVKK aydınlatma, GDPR Art. 13–14) in both languages, linked from public pages and the consent box; a daily cron erases archived applications past retention and expired sessions.

## Phase 11: Endings and Everyday Promises (2026-12-05)

- **WP-37: Leaving With Dignity** (`done`) — a last day and a reason category (no free text), leaving tasks (exit shura, handover, access, final pay with unused leave, SGK notice, certificate), payroll to the last day plus unused annual leave (İş K. md. 59), the record closing after the last day, and a printable certificate of employment (md. 28).
- **WP-38: The Weekday Email** (`done`) — 09:17 in Türkiye on weekdays, one email per person listing what they owe others that day (late candidate answers, leave to decide, check-ins due, covenants to accept); nothing owed, nothing sent; the person's own switch on Kaydım.
- **WP-39: Full Organization Export** (`done`) — every record as one JSON file for admins after a strong sign-in, secrets left out, audited.

## Phase 12: Answerable Hiring (2026-12-05)

- **WP-40: Hiring Managers by Name** (`done`) — chosen from the team when an opening is made or edited, validated as someone still here, shown on the board; the weekday email reaches them for late answers.
- **WP-41: Public Answer Track Record** (`done`) — an admin may show candidates, on the careers pages, how often the answer promise was kept over 180 days and the median time to a first answer; off by default, shown only from five settled applications, never a name.

## Phase 13: Fair Interviews (2026-12-05)

- **WP-42: Structured, Independent Interviews** (`done`) — each opening lists up to eight job-related criteria; candidates get named interviewers (told by email, without the candidate's name); a review rates the criteria on a four-step evidence scale; an interviewer sees the others' reviews only after writing their own, in the console and through the API; the spread per criterion is shown, never one total for the person; unwritten reviews join the morning email.

## Phase 14: Written Offers (2026-12-05)

- **WP-43: Written Offers** (`done`) — an organization admin (strong sign-in) sends a written offer: start date, way of working, monthly gross pay and payment day, what the organization promises, and 3–30 days to answer. The candidate reads it on a private link (`/offers/<secret>`, hash only) and accepts or declines (with an optional note) themselves; accepting creates the person, their pay terms from the start date and onboarding in one step. Offers can be withdrawn with a note and expire daily; the person who sent it is told of the answer; pay is shown to admins only and never written to the audit log.

## Phase 15: Onboarding (2026-12-05)

- **WP-44: Verified Setup, Any Name** (`done`) — HR can be set up for a new organization with any name: after a six-digit code sent to the HR contact email is entered (15 minutes, five tries, three sends, five setups a day), login makes "<name> · HR" with the person as owner and HR on (`OrganizationProvisioning.createSelfService`), and HR opens it. An organization the person owns or administers in login goes through the same code. A 2earl team (an app's own staff group) is shown as such and offered a new organization, instead of a setup login refuses. Someone in no organization lands on the new-organization page. The verified address becomes reply-to on email to candidates.
