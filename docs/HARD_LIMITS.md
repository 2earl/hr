# Hard Limits & Rules — 2earl HR (`hr.2earl.com`)

These limits are **inviolable**. No commercial pressure, customer request, or convenience may override them.

---

## 1. Ethical & Islamic Adab/Akhlaq Limits

1. **Zero Surveillance ("No Bossware"):**
   - Never collect, store, or process keystrokes, mouse activity, screenshots, webcam feeds, location tracking, or "active/idle" scores.
2. **Human Accountability in Decisions (_Al-Amanah_):**
   - Hiring rejections, promotions, disciplinary actions, and terminations must **always** be decided by an accountable human with structured reasoning. Never auto-reject or auto-rank candidates with opaque AI/ML scores.
3. **Respectful & Timely Communication (_Al-Adab_):**
   - Candidates are never treated as disposable leads. Every application flow must support clear status visibility and dignified closure (no indefinite ghosting).
4. **Private & Constructive Feedback (_Naseehah_ & _Sitr_):**
   - Interview feedback and _Firasah_ discernment tags are strictly confidential to authorized _shura_ reviewers, never exposed to candidates or used for public shaming.
5. **Discernment (_Firasah_), Never Entrapment (_Makr_) or Prying (_Tajassus_):**
   - Asymmetric prompts and micro-_amanah_ observations must remain **honest, realistic, and dignified**. Never fabricate fake emergencies, lie to candidates, or pry into private personal life/worship.
   - **Never compute an automated "taqwa score" or "morality rank."** _Irfan_ and _Ilm_ inform human _shura_ judgment only.
6. **Halal Commerce (_No Riba, No Gharar, No Data Monetization_):**
   - Never sell, rent, or broker candidate/employee data.
   - Never charge compounding late fees or deceptive dark-pattern renewals.
   - Always allow full, machine-readable data export (`GET /v1/orgs/:orgId/people/:personId/export` and `AccountEvents.exportUser`).

---

## 2. Privacy, Legal & Data Protection Limits

1. **EU-Only Residency:** All D1 databases and future object storage must stay in `jurisdiction = "eu"` (GDPR & KVKK compliant).
2. **Explicit Consent:** Public candidate applications require explicit `consent: true` recorded with timestamp `consent_at`.
3. **Zero PII in Logs & Audit Details:**
   - `audit_logs.detail_json`, application logs, error responses, and URLs must **never** contain names, emails, phone numbers, or free-text notes.
4. **Retention & Erasure:**
   - Archived candidate data must be purgeable via org retention policy (`POST /v1/orgs/:orgId/compliance/retention`) and individual right-to-erasure (`DELETE /v1/orgs/:orgId/candidates/:candidateId`).

---

## 3. Security & Architecture Limits

1. **Fail-Closed Authorization:**
   - All org-scoped API routes must enforce permissions through `login`'s `Authorization` Service Binding (`explain` + `checkIam`). Outage = HTTP `503`, never allow.
2. **Strict Multi-Tenant Isolation:**
   - Every tenant-scoped SQL query must include `WHERE org_id = ?` and verify the caller's `orgId` matches `:orgId`.
3. **Pure Portable Domain (`src/domain/**`):**
   - Zero Cloudflare, Hono, network, clock, or randomness globals in `src/domain/**`.
4. **Worker CPU Budget:**
   - Every HTTP request must execute in `< 10 ms` CPU time.
5. **Bilingual Integrity:**
   - Turkish (`tr`) is the default language; English (`en`) is secondary.
