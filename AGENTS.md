# Rules for implementation sessions (`2earl/hr`)

This project builds **2earl HR** (`hr.2earl.com`): an HR, recruiting, and people operations platform grounded in **Islamic Adab (أدب), Akhlaq (أخلاق), and Hikmat (حكمة)**.
The documents in `docs/` are the shared memory across sessions. Follow these rules without exception.

## Before writing code

1. Read `docs/STATUS.md`, your target work package in `docs/ROADMAP.md`, `docs/HARD_LIMITS.md`, and `docs/PROJECT_MANAGEMENT.md`.
2. Take **one** work package (WP) at a time. All of its `Depends on` entries must be `done` in `docs/STATUS.md`.
3. Mark your WP `in progress` in `docs/STATUS.md` before or in your first commit.

## Ethical & Hikmat Hard Limits (Non-Negotiable)

- **No Surveillance / Bossware:** Never implement keystroke logging, screen/webcam capture, mouse tracking, or automated "productivity scores."
- **No Automated AI Rejection:** Humans hold the _amanah_ (trust) of hiring and people decisions. Never let an opaque algorithm auto-reject candidates or rank human worth.
- **No Ghosting / Indefinite Limbo:** Candidate workflows must support timely, dignified communication in Turkish and English.
- **No PII in Logs or Audit Details:** Personal data (names, emails, phone numbers, notes) never goes into `console.log`, error responses, URLs, or `audit_logs.detail_json`.
- **Halal & Dignified Commerce:** No dark patterns, no data monetization, no lock-in (full data export always available).

## Technical Hard Limits

- `src/domain/**` is **pure TypeScript**: no `cloudflare:*`, no `hono*`, no `fetch`, no `crypto`, no `Date.now()`, no `Math.random()`. Pass `Clock` and `RandomSource` as arguments. (Enforced by `eslint.config.js`.)
- **Fail-closed authorization:** Every org-scoped mutation/read enforces permissions via `login`'s `Authorization` Service Binding (`explain` + `checkIam`). If `AUTHZ` is unreachable, return HTTP `503` (`auth_unavailable`), never allow.
- **Multi-tenant isolation:** Every tenant table is scoped by `org_id`. Every query filters by `org_id`.
- **EU-only data residency:** D1 and any future storage must remain in `jurisdiction = "eu"` (GDPR & KVKK compliant).
- **Bilingual by default:** Turkish (`tr`) is the default language for everything a person sees; English (`en`) is secondary. All user-facing strings go through `src/i18n.ts`.
- **Worker CPU budget:** Keep every request under 10 ms CPU. No heavy image/PDF decoding or large JSON loops in the Worker.

## Stack

Node 22+, pnpm, TypeScript (strict), Hono, `jose`, Wrangler, Vitest with `@cloudflare/vitest-plugin`, ESLint + Prettier, D1 migrations in `migrations/NNNN_name.sql`, Terraform in `infra/`.

## Finishing

- `pnpm typecheck && pnpm lint && pnpm test && pnpm build` must all pass.
- Update `docs/STATUS.md` (mark WP `done` or `blocked` with notes).
- Work on a branch, open a PR, merge it once `ci` passes, and **always observe the `ci` run** and report any failure immediately.
- Production deploys only after the owner approves: ask, then start `deploy` (`workflow_dispatch` on `main`) and observe it. A merge does not deploy by itself.
