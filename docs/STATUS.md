# Status — 2earl HR (`hr.2earl.com`)

**Last updated:** 2026-12-02

## Work Packages

| WP    | Title                                                    | Status | Notes                                                               |
| :---- | :------------------------------------------------------- | :----- | :------------------------------------------------------------------ |
| WP-01 | Repository, EU D1 Schema & CI/CD                         | `done` | Deployed at `https://hr.2earl.com` with EU D1 (`hr`).               |
| WP-02 | 2earl Login OIDC/PKCE, IAM & AccountEvents               | `done` | PR `2earl/login#135` merged and deployed to `login.2earl.com`.      |
| WP-03 | Recruiting & ATS + Public Feeds + Meet First             | `done` | JSON/HTML feeds, Meet First apply, stages, feedback, hire, erasure. |
| WP-04 | People Directory, Leave, Audit & `/app` Console          | `done` | Onboarding tasks, SCIM sync, leave, hash-chained audit, `/app`.     |
| WP-05 | Adab-First Candidate Stewardship (No-Ghosting SLA)       | `done` | Blind review, SLA overdue tracking, dignified TR/EN responses.      |
| WP-06 | Firasah & Non-Obvious Signal Engine (Person Acquisition) | `done` | Asymmetric prompts, markers, touchpoints, Shura mirror.             |
| WP-07 | Amanah Covenants, 30/60/90-Day Shura & Trust Continuity  | `done` | Mutual covenants, acknowledgements, 30/60/90-day Shura check-ins.   |
| WP-08 | Adl Leave Equity & Hijri/National Holiday Calendars      | `done` | Holiday calendars, TR/Eid seeding, equitable working-day count.     |
| WP-09 | `2earl.com/careers` Integration & Service Accounts       | `done` | SA binding management + public feed apply_url & careers_url.        |
| WP-10 | Naseehah Growth & Sincere Counsel Reviews                | `done` | Non-ranking, private Naseehah reviews + mutual person reflection.   |
| WP-11 | Halal Payroll & Zakat-Ready Summaries                    | `done` | Compensation terms, monthly payroll summary, zero riba/late fees.   |
| WP-12 | On-Premises / Self-Hosted Packaging                      | `done` | Pure domain barrel export, Node adapters, and SELF_HOSTING.md.      |
| WP-13 | Organization Switcher & Enrolment UI in `/app`           | `done` | Org selector, self-service enrolment, and CSRF-protected switching. |

## Notes for the next session

- **2026-12-03, security fix outside the work packages (`POST /v1/orgs`):** setting an organization up in HR now asks login first. Before, any signed-in account could create the HR record for any organization ID with a name and slug of its choice, and a real owner's sign-up left HR switched off in login (the enrol call needed `hr:tenants.manage` and its failure was swallowed). Now: the caller must be the organization's owner or admin (login turns HR on through `OrganizationProvisioning.enrolSelfService`) or hold `hr:tenants.manage` (`Authorization.enrol`); nothing is kept when login refuses, has HR suspended or removed, or can't be asked (503). The `PROVISION` binding carries `props: { service: "hr" }`. Tests: `test/org-setup.test.ts`.

- All Phase 1–3 roadmap Work Packages (`WP-01`–`WP-12`) are `done` and deployed at `https://hr.2earl.com`.
- `2earl/login#135` is merged and deployed on `login.2earl.com`; live OIDC/PKCE redirect and `/auth/client.json` verified.
