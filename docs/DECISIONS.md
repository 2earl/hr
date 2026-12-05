# Decisions

Decisions taken for the owner (Ferhat asked on 2026-12-05 that they be made for him). Each can be
revisited; the code and tests name the rule.

## 2026-12-05 — Payroll basis (WP-33)

- **A month is 30 payable days** whatever its length (İş Kanunu md. 49; SGK prim günü). February
  pays 30 days; the 31st adds nothing.
- **Unpaid leave counts calendar days**, weekends and holidays inside it included, as SGK counts
  "eksik gün". Deducted at a thirtieth of the term in force; never below zero.
- **Joiners** are paid the calendar days from their first day to the month's end (at most 30);
  no term before its effective day.
- **Raises and new terms** apply from their effective day; the month's payable days are shared
  over the days each term was in force. Rounded once per person to the minor unit.
- Leavers: HR has no end date yet; a terminated person drops out of payroll. Add an end date
  before the first leaver's last month.

## 2026-12-05 — Email (WP-34)

- Cloudflare Email Service (`send_email` binding `MAILER`), sender **noreply@2earl.com**, the
  same as login — the domain is already set up. Sender name: the organization's name.
- Candidates get the receipt (with their private status link) and every reply. Managers hear of
  leave requests (never the reason); people hear the decision.
- No reply-to: answers belong on the status page or with the organization directly.

## 2026-12-05 — AI processing region (WP-30)

- Anthropic's first-party API, processed in the USA (no EU option as of 2026-12), behind an
  organization opt-in with personal details removed, named in `/privacy`. Moving to Bedrock
  (eu-central-1) or Vertex (europe-west) is the path if an organization needs EU-only
  processing; the `CLAUDE` binding exists for it.

## 2026-12-05 — Forms without JavaScript (WP-35)

- One endpoint, `POST /form`, rather than a second set of HTML routes: it rebuilds the JSON the
  script would send and asks the same API, so permissions, CSRF and validation stay in one place.

## 2026-12-05 — Retention (WP-36)

- Archived applications are erased automatically, daily, after the organization's retention
  period (default 365 days), with their messages, reviews and observations.

## 2026-12-05 — Leaving (WP-37)

- The reason is a category only (resignation, end of contract, mutual agreement, dismissal,
  retirement, other); no free text, so no judgment is written into a record that outlives the
  relationship. The certificate of employment says nothing about the reason or performance.
- Payroll pays to the last day (calendar days; 30 if the person stays to the month's end) and, in
  that month, the unused annual leave of the leaving year at a thirtieth per day (md. 59).
  Severance and notice pay (kıdem/ihbar) stay a task for the accountant: they depend on contract
  history HR doesn't hold.

## 2026-12-05 — The weekday email (WP-38)

- On by default for everyone with a linked account; one switch on Kaydım. Sent at 06:17 UTC
  (09:17 Türkiye), Monday–Friday, only when something is owed. Lists promises, never scores; never
  the reason for a leave request.

## 2026-12-05 — Public track record (WP-41)

- Opt-in per organization, not default: publishing performance is the organization's choice.
  Shown only from five settled applications in 180 days so no single candidate's case can be read
  out of it. The wording avoids Turkish case suffixes after a percentage ("oran: %60").

## 2026-12-05 — Interviews (WP-42)

- Four-step evidence scale (no evidence · some · meets · strong evidence) with no middle option,
  rated per criterion and left blank when unsure. No total across criteria and no comparison
  across candidates: the spread is shown per criterion for people to discuss.
- Independence applies to named interviewers only; recruiters and hiring managers who don't
  interview see every review.

## 2026-12-05 — Offers (WP-43)

- Only organization admins send offers, after a strong sign-in, because offers carry pay.
- An offer can't be edited once sent; withdraw it (the candidate is told, with a note) and send a
  new one. At most one open offer per candidate.
- The candidate's acceptance is the hiring step: no one retypes the record or the pay.
- The offer link lives at `/offers/<secret>`, outside `/careers`, and is kept as a hash only.

## 2026-12-05 — Onboarding (WP-44)

- Organizations HR makes in login are named "<name> · HR" (a suffix, so the name reads first);
  login doesn't need unique names, and the mark shows what they were made for. HR keeps the plain
  name. Names are limited to 55 characters so the login name fits its 60.
- Email is verified with a six-digit code (not a link), so the person stays on the page; the
  verified address is the organization's HR contact and the reply-to of candidate email.
- Teams can't be HR customers (login's rule); they are labelled and offered a new organization.
