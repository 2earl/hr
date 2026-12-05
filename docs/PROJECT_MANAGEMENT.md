# Project Management Strategy — 2earl HR

> **Method:** _Hikmat_ (placing every action in its right place and time), _Itqan_ (excellence and thoroughness in craft), _Shura_ (consultation and transparent review), and _Maslahah_ (prioritizing genuine human benefit over feature bloat).

---

## 1. Core Operating Principles

1. **Intention Before Execution (_Niyyah_):**
   Every feature must answer: _"Does this uphold adab, justice, and amanah for the people affected by it?"_ If a feature increases control at the expense of dignity (e.g., surveillance, automated rejection), it is rejected regardless of market demand.
2. **Documents as Shared Memory:**
   - `docs/STATUS.md` holds live state (what is done, in progress, or blocked).
   - `docs/ROADMAP.md` defines discrete Work Packages (WPs).
   - `docs/HARD_LIMITS.md` defines inviolable boundaries.
   - `AGENTS.md` governs every implementation session.
3. **One Work Package at a Time (_Itqan_):**
   - Never bundle unrelated changes. Each WP has explicit dependencies, file scope, and acceptance criteria verified by automated tests.
4. **Fail-Closed & Verifiable Craft:**
   - No change is considered done until `pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass locally **and** CI + live deployment smoke tests succeed.
5. **Continuous Deployment Observation:**
   - Every push to `main` is observed through `ci`, and every approved deploy through `deploy` (and `infra` when `infra/**` changes). Any failure is diagnosed and resolved immediately.

---

## 2. Decision-Making Framework (Shura & Mizan)

When evaluating a design or product decision, we weigh four criteria in order:

1. **Akhlaq & Hard Limits:** Does it violate privacy, dignity, or Islamic ethics? (Immediate veto.)
2. **Security & Isolation:** Does it preserve fail-closed `Authorization` checks and strict `org_id` isolation?
3. **Simplicity & Maintainability:** Can it live cleanly in pure TypeScript (`src/domain/**`) and stay under the 10 ms Worker CPU budget?
4. **User Benefit (_Maslahah_):** Does it solve a real problem for candidates, employees, or HR stewards in Turkish and English?

---

## 3. Release & Operations Cadence

- **Trunk-based on `2earl/hr` (`main`)** with automated `ci.yml` (`typecheck`, `lint`, `test`, `build`) and `deploy.yml` (`d1 migrations apply`, `wrangler deploy`, live `/healthz` smoke test). `deploy.yml` runs only by hand (`workflow_dispatch` on `main`), after the owner approves what was merged; a merge does not deploy by itself.
- **Cross-repo coordination (`2earl/login`, `2earl/website`):** Changes to shared ecosystem contracts (scopes, roles, `AccountEvents`) are proposed via PR with full test parity.
- **Zero-downtime D1 migrations:** Additive, numbered migrations (`migrations/NNNN_name.sql`), tested against Miniflare D1 before remote application.
