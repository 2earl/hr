# Status — 2earl HR (`hr.2earl.com`)

**Last updated:** 2026-12-02

## Work Packages

| WP    | Title                                                    | Status    | Notes                                                               |
| :---- | :------------------------------------------------------- | :-------- | :------------------------------------------------------------------ |
| WP-01 | Repository, EU D1 Schema & CI/CD                         | `done`    | Deployed at `https://hr.2earl.com` with EU D1 (`hr`).               |
| WP-02 | 2earl Login OIDC/PKCE, IAM & AccountEvents               | `done`    | PR `2earl/login#135` open with all checks passing.                  |
| WP-03 | Recruiting & ATS + Public Feeds + Meet First             | `done`    | JSON/HTML feeds, Meet First apply, stages, feedback, hire, erasure. |
| WP-04 | People Directory, Leave, Audit & `/app` Console          | `done`    | Onboarding tasks, SCIM sync, leave, hash-chained audit, `/app`.     |
| WP-05 | Adab-First Candidate Stewardship (No-Ghosting SLA)       | `done`    | Blind review, SLA overdue tracking, dignified TR/EN responses.      |
| WP-06 | Firasah & Non-Obvious Signal Engine (Person Acquisition) | `planned` | Next up. Depends on WP-03, WP-05.                                   |
| WP-07 | Amanah Covenants, 30/60/90-Day Shura & Trust Continuity  | `planned` | Depends on WP-04.                                                   |
| WP-08 | Adl Leave Equity & Hijri/National Holiday Calendars      | `planned` | Depends on WP-04.                                                   |
| WP-09 | `2earl.com/careers` Integration & Service Accounts       | `planned` | Depends on WP-02, WP-03.                                            |

## Notes for the next session

- `2earl/hr` is live at `https://hr.2earl.com/healthz` and `https://hr.2earl.com/v1/manifest.json`.
- `2earl/login#135` registers `hr` in `login.2earl.com`; waiting for owner merge & deploy.
- Next implementation target: **WP-06** (Firasah & Non-Obvious Signal Engine / "Person Acquisition").
