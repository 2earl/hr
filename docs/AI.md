# Hikmat Assist — AI in 2earl HR

AI in 2earl HR drafts and explains. **It never decides, screens, ranks or scores a person.**
Every draft lands in a field a person reads, edits and sends; nothing an AI writes reaches a
candidate or employee by itself.

## What it does (and where)

| Feature                                          | Where                                 | Permission                  | What is sent                                                     |
| :----------------------------------------------- | :------------------------------------ | :-------------------------- | :--------------------------------------------------------------- |
| Posting draft (`POST /ai/job-ad`)                | İşe alım → new opening, edit opening  | `hr:jobs.write`             | Role, team, location, the team's notes                           |
| Inclusive language check (`/ai/inclusive-check`) | same                                  | `hr:jobs.write`             | The posting text                                                 |
| Interview guide (`/ai/jobs/:id/interview-kit`)   | An opening's board                    | `hr:jobs.read` (on the job) | The posting (title, description, requirements)                   |
| Candidate note (`/ai/candidates/:id/note`)       | Candidate page, under each reply kind | `hr:candidates.write`       | Role, organization name, message kind, the recruiter's words     |
| Ask HR (`/me/ask`)                               | Bugün / Today                         | Own HR record (ownership)   | Leave types, holidays, the asker's own balances, onboarding, SLA |
| Counsel tone (`/ai/counsel-tone`)                | A person's page, under Naseehah       | `hr:people.read`            | The manager's draft                                              |

Inspired by what works elsewhere — Teamtailor's and Workable's posting drafts, Textio's inclusive
language checks, Ashby's structured interview guides, Personio's and HiBob's policy assistants,
Lattice's writing help — and deliberately **not** by résumé screening, candidate ranking,
"fit" scores, sentiment analysis of employees or attrition prediction, which the hard limits
forbid.

## What never leaves

- Applications (answers, Meet First notes, links), interview reviews, Firasah observations,
  covenants, check-ins and Naseehah records are never sent.
- Before a request leaves, `redactPersonalData` (`src/domain/ai.ts`) replaces emails, phone and
  ID numbers (nine digits or more), IBANs, links and the names of the people involved
  (candidate, the person counselled, the asker) with placeholders.
- Over-redaction is accepted; a leak is not. Members are asked not to type other names.

## Where it runs, what is kept

- Off for every organization until an admin turns it on (Ayarlar → Yapay zekâ yardımı) with a
  strong sign-in; turning it on or off is audited.
- Requests go to Anthropic's Claude Messages API (`claude-sonnet-5-5`, `AI_MODEL` overrides).
  The first-party API processes in the USA (as of 2026-12 it offers `global` or `us` inference,
  no EU option). Anthropic does not train on API data by default. This is a third-country
  transfer under GDPR/KVKK: the organization's privacy notice must name it, and Anthropic's DPA
  (SCCs) covers it. For EU-only processing, route through Claude on AWS Bedrock (eu-central-1)
  or Google Vertex AI (europe-west) — the `CLAUDE` service binding exists for such a gateway.
- HR keeps only counts per organization, month and feature (`ai_usage`). Prompts and answers
  are not stored or logged.
- Limits: 300 requests per organization per day, 40 per member per hour (`429 ai_rate_limited`).

## Operating it

- The key: GitHub → `2earl/hr` → Settings → Environments → `production` → secret
  `ANTHROPIC_API_KEY`. Each deploy hands it to the Worker (`wrangler secret put`). Without it
  every AI route answers `503 ai_unavailable` and the console shows no AI help.
- Tests use a stand-in Claude (`vitest.config.ts`) that records what was sent, so they check
  that personal details never leave (`test/ai.test.ts`).
