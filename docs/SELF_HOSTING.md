# On-Premises & Self-Hosted Guide — 2earl HR

`src/domain/**` is 100% pure TypeScript with zero `cloudflare:*` or `hono*` dependencies. Organizations with strict data-residency or air-gapped requirements can run the domain engine and SQLite migrations on-premises.

## 1. Domain Portability

- Import pure domain logic from `src/domain/index.ts`:
  - `validateJobInput`, `validateCandidateApplication`, `canTransitionCandidateStage`
  - `computeSlaDueAt`, `isSlaOverdue`, `renderCandidateTemplate`, `redactCandidateForBlindReview`
  - `ASYMMETRIC_PROMPTS`, `validateFirasahMarkers`, `validateTouchpointInput`, `buildShuraMirror`
  - `validatePersonInput`, `defaultOnboardingTasks`, `validateCovenantInput`, `validateShuraCheckinInput`, `validateNaseehahInput`
  - `DEFAULT_TR_HIJRI_HOLIDAYS`, `countWorkingLeaveDays`
  - `validateCompensationInput`, `buildMonthlyPayrollSummary`
- Supply `nodeClock` and `nodeRandom` from `src/adapters/node.ts`.

## 2. Database Migrations

Apply the numbered SQLite migrations in order (`migrations/0001_init.sql` through `migrations/0007_halal_payroll.sql`) to your SQLite / libSQL instance.

## 3. Identity & Authorization

- **Connected to 2earl Login:** Configure OIDC + PKCE S256 against `https://login.2earl.com` using the manifest in `src/domain/authz-manifest.ts`.
- **Air-gapped / Local IdP:** Point `LOGIN_ORIGIN` to any OIDC + PKCE S256 provider and implement the `AuthzBinding` interface against your local RBAC/IAM store (always failing closed on error).
