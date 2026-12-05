import { verifyAuditChain } from '../audit';
import { escHtml } from '../brand';
import type { HrPermission } from '../domain/authz-manifest';
import {
  ADAB_SIGNALS,
  ASYMMETRIC_PROMPTS,
  BLAME_POSTURES,
  CORRECTION_RESPONSES,
  CREDIT_POSTURES,
  GHIBA_RESTRAINTS,
  TOUCHPOINT_CONTEXTS,
} from '../domain/firasah';
import { monthBounds } from '../domain/payroll';
import {
  canTransitionCandidateStage,
  EMPLOYMENT_TYPES,
  REMOTE_POLICIES,
} from '../domain/recruiting';
import {
  CANDIDATE_MESSAGE_KINDS,
  redactCandidateForBlindReview,
  renderCandidateTemplate,
} from '../domain/stewardship';
import { buildPromiseReport, type Ratio } from '../domain/promise-report';
import { formatMoney } from '../domain/offers';
import { mayReadOthersReviews, parseCriteria, ratingSpread } from '../domain/scorecard';
import { dueCheckins, milestoneDueDates } from '../domain/trust-ledger';
import type { CandidateStage } from '../domain/types';
import type { ConsoleText, Dictionary, Lang, PeopleOpsText, WorkspaceText } from '../i18n';
import { offerText } from '../i18n';
import { aiHelper, apiForm, dateText, day, input, select, selectWith, textarea } from './forms';
import { pageHead, panel, type Row, rows, sectionHref, stats, status, type Stat } from './layout';

/** What every console page knows: who is asking, in which organization, in which language. */
export interface PageCtx {
  db: D1Database;
  org: { id: string; name: string; slug: string };
  lang: Lang;
  dict: Dictionary;
  text: ConsoleText;
  ops: PeopleOpsText;
  ws: WorkspaceText;
  can: ReadonlySet<HrPermission>;
  userId: string;
  /** Unix seconds. */
  now: number;
  /** A strong (AAL2) sign-in within 12 hours. */
  strong: boolean;
  /** Hikmat Assist is on for the organization and the service has a key. */
  ai: boolean;
  /** The service has an AI key (whether or not the organization turned AI on). */
  aiKey: boolean;
}

const today = (ctx: PageCtx) => new Date(ctx.now * 1000).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const words = (ctx: PageCtx) => ctx.dict as unknown as Record<string, string>;
const lbl = (ctx: PageCtx, code: string) => ctx.text.labels[code] ?? code;
const stageWord = (ctx: PageCtx, s: string) => ctx.text.messageKinds[s] ?? lbl(ctx, s);

export const BOARD_STAGES: readonly CandidateStage[] = [
  'applied',
  'meet_first',
  'interview',
  'offer',
  'hired',
];

// ---------------------------------------------------------------------------------------------
// Today

/** Today: what waits for this person, and what the organization still owes (scores no one). */
export async function renderToday(ctx: PageCtx): Promise<{ html: string; waiting: number }> {
  const { db, org, ws, can, userId } = ctx;
  const d = today(ctx);
  const steward = can.has('hr:people.write');
  const approver = can.has('hr:leave.approve');
  const recruiter = can.has('hr:candidates.read');

  const [meRes, peopleRes, checkinsRes, leaveRes, candRes, covRes, awayRes] = await db.batch([
    db
      .prepare('SELECT id FROM people WHERE org_id = ? AND user_id = ? LIMIT 1')
      .bind(org.id, userId),
    db
      .prepare(
        `SELECT p.id, p.full_name, p.start_date, p.status, m.user_id AS manager_user_id
         FROM people p LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
         WHERE p.org_id = ? AND p.status != 'terminated' LIMIT 1000`,
      )
      .bind(org.id),
    db
      .prepare(
        "SELECT person_id, milestone FROM shura_checkins WHERE org_id = ? AND milestone != 'periodic'",
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT lr.id, lr.start_date, lr.end_date, p.full_name, p.user_id, m.user_id AS manager_user_id
         FROM leave_requests lr
         JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
         LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
         WHERE lr.org_id = ? AND lr.status = 'pending' ORDER BY lr.start_date ASC LIMIT 200`,
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT c.id, c.full_name, c.stage, c.sla_due_at, c.job_id, j.title AS job_title, j.blind_review
         FROM candidates c JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
         WHERE c.org_id = ? AND c.stage NOT IN ('hired', 'archived') AND c.sla_due_at IS NOT NULL
         ORDER BY c.sla_due_at ASC LIMIT 500`,
      )
      .bind(org.id),
    db
      .prepare(
        'SELECT COUNT(*) AS n FROM amanah_covenants WHERE org_id = ? AND manager_acknowledged_at IS NULL',
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT DISTINCT p.full_name FROM leave_requests lr
         JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
         WHERE lr.org_id = ? AND lr.status = 'approved' AND lr.start_date <= ? AND lr.end_date >= ?
         ORDER BY p.full_name LIMIT 50`,
      )
      .bind(org.id, d, d),
  ]);

  const myId = ((meRes?.results ?? []) as { id: string }[])[0]?.id ?? null;
  const people = (peopleRes?.results ?? []) as {
    id: string;
    full_name: string;
    start_date: string;
    status: string;
    manager_user_id: string | null;
  }[];
  const recorded = new Map<string, Set<string>>();
  for (const r of (checkinsRes?.results ?? []) as { person_id: string; milestone: string }[]) {
    const set = recorded.get(r.person_id) ?? new Set<string>();
    set.add(r.milestone);
    recorded.set(r.person_id, set);
  }

  const items: Row[] = [];

  // Leave this person decides: their reports', or anyone's for a people steward; never their own.
  const leave = (leaveRes?.results ?? []) as {
    id: string;
    start_date: string;
    end_date: string;
    full_name: string;
    user_id: string | null;
    manager_user_id: string | null;
  }[];
  const mine = approver
    ? leave.filter((l) => l.user_id !== userId && (steward || l.manager_user_id === userId))
    : [];
  for (const l of mine) {
    items.push({
      icon: 'İ',
      tone: 'wait',
      title: ws.leaveToDecide(l.full_name),
      href: sectionHref('leave', ctx.lang),
      note: `${dateText(ctx.lang, l.start_date)} → ${dateText(ctx.lang, l.end_date)}`,
    });
  }

  // Check-ins owed: a steward for everyone, a manager for their reports.
  const owed = people
    .filter((p) => p.id !== myId && (steward || p.manager_user_id === userId))
    .flatMap((p) =>
      dueCheckins(p.start_date, d, recorded.get(p.id) ?? new Set()).map((due) => ({ p, due })),
    );
  for (const { p, due } of owed) {
    items.push({
      icon: 'İş',
      tone: due.late ? 'late' : 'wait',
      title: ws.checkinOwed(p.full_name, lbl(ctx, due.milestone)),
      href: sectionHref('people', ctx.lang, `&person=${encodeURIComponent(p.id)}`),
      note: due.late
        ? ws.lateSince(dateText(ctx.lang, due.due))
        : ws.dueBy(dateText(ctx.lang, due.due)),
    });
  }

  // Candidates whose answer is late or due within three days.
  const cands = recruiter
    ? ((candRes?.results ?? []) as {
        id: string;
        full_name: string;
        stage: CandidateStage;
        sla_due_at: number;
        job_title: string;
        blind_review: number;
      }[])
    : [];
  const lateCands = cands.filter((c) => c.sla_due_at < ctx.now);
  for (const c of cands.filter((x) => x.sla_due_at < ctx.now + 3 * 86_400)) {
    const name = redactCandidateForBlindReview(
      {
        id: c.id,
        full_name: c.full_name,
        email: '',
        phone: null,
        linkedin_url: null,
        portfolio_url: null,
        stage: c.stage,
      },
      c.blind_review === 1,
    ).full_name;
    const late = c.sla_due_at < ctx.now;
    items.push({
      icon: 'A',
      tone: late ? 'late' : 'wait',
      title: ws.candidateWaiting(name, c.job_title),
      href: sectionHref('jobs', ctx.lang, `&candidate=${encodeURIComponent(c.id)}`),
      note: late
        ? ws.lateSince(dateText(ctx.lang, c.sla_due_at))
        : ws.dueBy(dateText(ctx.lang, c.sla_due_at)),
    });
  }

  // Interviews this person was named for and hasn't reviewed yet (WP-42).
  if (myId) {
    const due = await db
      .prepare(
        `SELECT c.id, j.title AS job_title FROM candidate_interviewers ci
         JOIN candidates c ON c.id = ci.candidate_id AND c.org_id = ci.org_id
         JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
         WHERE ci.org_id = ? AND ci.person_id = ? AND c.stage IN ('meet_first', 'interview', 'offer')
           AND NOT EXISTS (SELECT 1 FROM candidate_feedback f
                           WHERE f.org_id = ci.org_id AND f.candidate_id = ci.candidate_id AND f.author_id = ?)
         LIMIT 20`,
      )
      .bind(org.id, myId, userId)
      .all<{ id: string; job_title: string }>();
    for (const r of due.results) {
      items.push({
        icon: 'G',
        tone: 'wait',
        title: ws.reviewOwed(r.job_title),
        href: sectionHref('jobs', ctx.lang, `&candidate=${encodeURIComponent(r.id)}`),
        note: ws.independentShort,
      });
    }
  }

  // The person's own part of their mutual promises.
  if (myId) {
    const [cov, chk, nas] = await db.batch([
      db
        .prepare(
          'SELECT COUNT(*) AS n FROM amanah_covenants WHERE org_id = ? AND person_id = ? AND person_acknowledged_at IS NULL',
        )
        .bind(org.id, myId),
      db
        .prepare(
          'SELECT COUNT(*) AS n FROM shura_checkins WHERE org_id = ? AND person_id = ? AND person_responded_at IS NULL',
        )
        .bind(org.id, myId),
      db
        .prepare(
          'SELECT COUNT(*) AS n FROM naseehah_reviews WHERE org_id = ? AND person_id = ? AND acknowledged_at IS NULL',
        )
        .bind(org.id, myId),
    ]);
    const n = (r: typeof cov) => ((r?.results ?? [])[0] as { n: number } | undefined)?.n ?? 0;
    const meHref = sectionHref('me', ctx.lang);
    if (n(cov))
      items.push({
        icon: 'S',
        tone: 'info',
        title: ws.covenantToAccept,
        href: meHref,
        end: String(n(cov)),
      });
    if (n(chk))
      items.push({
        icon: 'İş',
        tone: 'info',
        title: ws.checkinToAnswer,
        href: meHref,
        end: String(n(chk)),
      });
    if (n(nas))
      items.push({
        icon: 'N',
        tone: 'info',
        title: ws.counselToRead,
        href: meHref,
        end: String(n(nas)),
      });
  }

  // Late things first.
  const order = { late: 0, wait: 1, info: 2, good: 3 } as const;
  items.sort((a, b) => order[a.tone ?? 'good'] - order[b.tone ?? 'good']);

  const owes: Stat[] = [];
  if (recruiter) {
    owes.push({
      label: ws.answersOwed,
      value: cands.length,
      note: ws.answersLate(lateCands.length),
      tone: lateCands.length ? 'late' : cands.length ? 'wait' : undefined,
      href: sectionHref('jobs', ctx.lang),
    });
  }
  if (steward) {
    const allOwed = people.flatMap((p) =>
      dueCheckins(p.start_date, d, recorded.get(p.id) ?? new Set()),
    );
    owes.push({
      label: ws.checkinsOwed,
      value: allOwed.length,
      tone: allOwed.some((x) => x.late) ? 'late' : allOwed.length ? 'wait' : undefined,
      href: sectionHref('people', ctx.lang),
    });
    const open = ((covRes?.results ?? [])[0] as { n: number } | undefined)?.n ?? 0;
    owes.push({ label: ws.covenantsOpen, value: open, tone: open ? 'wait' : undefined });
  }
  if (approver) {
    owes.push({
      label: ws.leavePending,
      value: mine.length,
      tone: mine.length ? 'wait' : undefined,
      href: sectionHref('leave', ctx.lang),
    });
  }

  const away = ((awayRes?.results ?? []) as { full_name: string }[]).map((a) => a.full_name);
  const joiners = people
    .filter((p) => p.start_date >= addDays(d, -14) && p.start_date <= addDays(d, 14))
    .sort((a, b) => (a.start_date < b.start_date ? -1 : 1));

  const checklist = await gettingStarted(ctx, myId, people.length);

  const html = `${pageHead(ws.nav.today, ws.todayLede)}
    ${checklist}
    ${owes.some((o) => Number(o.value) > 0) ? `<h2 style="font-size:1.05rem;font-weight:500;margin:0 0 0.4rem">${escHtml(ws.whatWeOwe)}</h2><p class="muted" style="margin:0 0 0.75rem">${escHtml(ws.whatWeOweLede)}</p>${stats(owes)}` : ''}
    <div class="split">
      <div>${panel(ws.waitingForYou, rows(items.slice(0, 30), ws.nothingWaiting), { count: items.length, flush: true, current: items.length > 0 })}</div>
      <aside>
        ${
          ctx.ai && myId
            ? panel(
                ws.ai.askTitle,
                aiHelper({
                  id: 'ask-hr',
                  title: ws.ai.askTitle,
                  lede: ws.ai.askLede,
                  badge: ws.ai.badge,
                  resultLabel: ws.ai.result,
                  api: `/v1/orgs/${encodeURIComponent(org.id)}/me/ask`,
                  submit: ws.ai.askSubmit,
                  error: ctx.text.saveFailed,
                  inner: `<label class="field"><span>${escHtml(ws.ai.askInput)}</span><textarea name="question" rows="2" required minlength="3" maxlength="1000"></textarea></label>`,
                  bare: true,
                }),
              )
            : ''
        }
        ${can.has('hr:leave.read') ? panel(ws.awayToday, away.length ? `<ul class="rows">${away.map((n) => `<li><span class="ico" aria-hidden="true">${escHtml(n.slice(0, 1))}</span><div class="what">${escHtml(n)}</div></li>`).join('')}</ul>` : `<div class="panel-body"><p class="muted">${escHtml(ws.nobodyAway)}</p></div>`, { flush: true, count: away.length }) : ''}
        ${
          joiners.length && can.has('hr:people.read')
            ? panel(
                ws.newJoiners,
                rows(
                  joiners.map((p) => ({
                    icon: p.full_name.slice(0, 1),
                    tone: 'good' as const,
                    title: p.full_name,
                    href: sectionHref('people', ctx.lang, `&person=${encodeURIComponent(p.id)}`),
                    note: ws.startsOn(dateText(ctx.lang, p.start_date)),
                  })),
                  '',
                ),
                { flush: true, count: joiners.length },
              )
            : ''
        }
      </aside>
    </div>`;
  return { html, waiting: items.length };
}

/**
 * First steps for whoever runs HR in the organization, ticked as they get done; gone once all are.
 */
async function gettingStarted(
  ctx: PageCtx,
  myId: string | null,
  peopleCount: number,
): Promise<string> {
  const { db, org, ws, can, lang } = ctx;
  if (!can.has('hr:people.write') && !can.has('hr:jobs.write')) return '';
  const [jobsRes, settingsRes] = await db.batch([
    db
      .prepare(
        "SELECT COUNT(*) AS n, SUM(status = 'published') AS published FROM jobs WHERE org_id = ?",
      )
      .bind(org.id),
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM audit_logs WHERE org_id = ? AND action = 'org.settings_updated'",
      )
      .bind(org.id),
  ]);
  const jobs = ((jobsRes?.results ?? [])[0] ?? { n: 0, published: 0 }) as {
    n: number;
    published: number | null;
  };
  const settingsDone = (((settingsRes?.results ?? [])[0] as { n: number } | undefined)?.n ?? 0) > 0;
  const steps: { key: keyof typeof ws.start.steps; done: boolean; href: string; show: boolean }[] =
    [
      {
        key: 'self',
        done: myId !== null,
        href: sectionHref('me', lang),
        show: can.has('hr:people.write'),
      },
      {
        key: 'job',
        done: jobs.n > 0,
        href: sectionHref('jobs', lang),
        show: can.has('hr:jobs.write'),
      },
      {
        key: 'publish',
        done: (jobs.published ?? 0) > 0,
        href: sectionHref('jobs', lang),
        show: can.has('hr:jobs.write'),
      },
      {
        key: 'team',
        done: peopleCount > 1,
        href: sectionHref('people', lang),
        show: can.has('hr:people.write'),
      },
      {
        key: 'share',
        done: (jobs.published ?? 0) > 0,
        href: `/careers/${encodeURIComponent(org.slug)}`,
        show: can.has('hr:jobs.write'),
      },
      {
        key: 'settings',
        done: settingsDone,
        href: sectionHref('settings', lang),
        show: can.has('hr:org.admin'),
      },
    ];
  const shown = steps.filter((x) => x.show);
  if (!shown.length || shown.every((x) => x.done)) return '';
  const left = shown.filter((x) => !x.done).length;
  const item = (x: (typeof shown)[number]) => {
    const [title, note] = ws.start.steps[x.key];
    return `<li class="${x.done ? 'done' : ''}"><div class="what">${x.done ? `<strong>${escHtml(title)}</strong>` : `<a href="${escHtml(x.href)}">${escHtml(title)}</a>`}<small>${escHtml(note)}</small></div>${x.done ? `<span class="status good">${escHtml(ws.start.done)}</span>` : ''}</li>`;
  };
  // What's left stays in view; what's done folds into one line.
  const done = shown.filter((x) => x.done);
  return panel(
    ws.start.title,
    `<ol class="steps-list">${shown
      .filter((x) => !x.done)
      .map(item)
      .join('')}</ol>${
      done.length
        ? `<details class="steps-done"><summary>${escHtml(ws.start.doneCount(done.length, shown.length))}</summary><ol class="steps-list">${done.map(item).join('')}</ol></details>`
        : ''
    }`,
    { flush: true, count: left, current: true },
  );
}

// ---------------------------------------------------------------------------------------------
// Hiring

interface JobRow {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  status: string;
  applied: number;
  meet_first: number;
  interview: number;
  offer: number;
  hired: number;
  late: number;
}

/** Openings with their pipeline at a glance, and a new opening. */
/** People who can answer for an opening (the hiring manager select). */
async function hiringManagerOptions(ctx: PageCtx): Promise<[string, string][]> {
  const rows = await ctx.db
    .prepare(
      "SELECT id, full_name FROM people WHERE org_id = ? AND status != 'terminated' ORDER BY full_name LIMIT 500",
    )
    .bind(ctx.org.id)
    .all<{ id: string; full_name: string }>();
  return [['', '—'], ...rows.results.map((r): [string, string] => [r.id, r.full_name])];
}

export async function renderHiring(ctx: PageCtx): Promise<string> {
  const { db, org, ws, text, can, lang } = ctx;
  const managers = can.has('hr:jobs.write') ? await hiringManagerOptions(ctx) : [];
  const jobs = await db
    .prepare(
      `SELECT j.id, j.slug, j.title, j.department, j.location, j.status,
         SUM(c.stage = 'applied') AS applied, SUM(c.stage = 'meet_first') AS meet_first,
         SUM(c.stage = 'interview') AS interview, SUM(c.stage = 'offer') AS offer,
         SUM(c.stage = 'hired') AS hired,
         SUM(c.stage NOT IN ('hired', 'archived') AND c.sla_due_at < ?) AS late
       FROM jobs j LEFT JOIN candidates c ON c.job_id = j.id AND c.org_id = j.org_id
       WHERE j.org_id = ? AND j.status != 'archived'
       GROUP BY j.id ORDER BY (j.status = 'published') DESC, j.created_at DESC LIMIT 200`,
    )
    .bind(ctx.now, org.id)
    .all<JobRow>();
  const api = `/v1/orgs/${encodeURIComponent(org.id)}`;
  const writer = can.has('hr:jobs.write');
  const w = words(ctx);

  const prompts: [string, string][] = [
    ['', text.ownPrompt],
    ...ASYMMETRIC_PROMPTS.map((p): [string, string] => {
      const q = lang === 'en' ? p.prompt_en : p.prompt_tr;
      return [q, q];
    }),
  ];
  const newJob = writer
    ? `<details class="panel"><summary class="panel-head" style="cursor:pointer"><h2>${escHtml(text.newJob)}</h2></summary><div class="panel-body">${apiForm(
        {
          api: `${api}/jobs`,
          submit: text.createJob,
          error: text.saveFailed,
          inner: `${input('title', text.jobTitle, 'text', 'id="new-job-title" required minlength="2" maxlength="140"')}
          <div class="row">${input('department', text.department, 'text', 'id="new-job-department" required minlength="2" maxlength="80"')}${input('location', text.location, 'text', 'id="new-job-location" required minlength="2" maxlength="120"')}</div>
          <div class="row">${select(
            'employment_type',
            text.employmentType,
            EMPLOYMENT_TYPES.map((k) => [k, w[k] ?? k]),
          )}${select(
            'remote_policy',
            text.remotePolicy,
            REMOTE_POLICIES.map((k) => [k, w[k] ?? k]),
          )}</div>
          <label class="field"><span>${escHtml(text.description)}</span><textarea id="new-job-description" name="description" required minlength="10" maxlength="20000" rows="6"></textarea></label>
          <label class="field"><span>${escHtml(text.requirements)}</span><textarea name="requirements" maxlength="10000" rows="4"></textarea></label>
          ${selectWith('values_prompt', text.meetFirstPrompt, prompts, '')}
          ${selectWith('hiring_manager_id', ws.hiringManager, managers, '')}`,
        },
      )}${postingHelpers(ctx, 'new-job')}</div></details>`
    : '';

  const list = jobs.results.length
    ? `<ul class="rows">${jobs.results
        .map((j) => {
          const counts = BOARD_STAGES.map((s) => Number(j[s as keyof JobRow]) || 0);
          const active = counts.slice(0, 4).reduce((a, b) => a + b, 0);
          const total = counts.reduce((a, b) => a + b, 0) || 1;
          const funnel = `<span class="funnel" aria-hidden="true">${counts
            .map((n) => `<i style="width:${(n / total) * 100}%"></i>`)
            .join('')}</span>`;
          const next =
            j.status === 'published'
              ? { status: 'closed', label: text.close }
              : j.status === 'closed'
                ? { status: 'published', label: text.reopen }
                : { status: 'published', label: text.publish };
          const tone =
            j.status === 'published' ? 'good' : j.status === 'draft' ? 'wait' : undefined;
          return `<li><span class="ico${j.late ? ' late' : ''}" aria-hidden="true">${escHtml(j.title.slice(0, 1))}</span>
            <div class="what"><a href="${sectionHref('jobs', lang, `&job=${encodeURIComponent(j.id)}`)}">${escHtml(j.title)}</a>
              <small>${escHtml(j.department)} · ${escHtml(j.location)} · ${escHtml(ws.activeCandidates(active))}${j.late ? ` · <span class="sla-late">${escHtml(ws.answersLate(j.late))}</span>` : ''}</small>${funnel}</div>
            <span class="end" style="display:flex;gap:0.5rem;align-items:center">${status(lbl(ctx, j.status), tone)}${
              writer
                ? apiForm({
                    api: `${api}/jobs/${encodeURIComponent(j.id)}`,
                    method: 'PATCH',
                    extra: { status: next.status },
                    submit: next.label,
                    error: text.saveFailed,
                    quiet: true,
                  })
                : ''
            }</span></li>`;
        })
        .join('')}</ul>`
    : `<div class="panel-body"><p class="muted">${escHtml(text.empty.jobs)}</p></div>`;

  return `${pageHead(ws.nav.jobs, ws.hiringLede, `<a class="btn-quiet" href="/careers/${escHtml(org.slug)}">${escHtml(ws.careersPage)}</a>`)}
    ${newJob}
    ${panel(ws.openings, list, { flush: true, count: jobs.results.length })}`;
}

interface CandRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  meet_first_note: string;
  stage: CandidateStage;
  closure_reason: string | null;
  sla_due_at: number | null;
  last_responded_at: number | null;
  created_at: number;
  job_id: string;
}

const blindName = (c: CandRow, blind: boolean) => redactCandidateForBlindReview(c, blind);

/** One opening's candidates as a board, a column per stage; late answers on top of each column. */
export async function renderBoard(ctx: PageCtx, jobId: string): Promise<string | null> {
  const { db, org, ws, text, lang } = ctx;
  const job = await db
    .prepare(
      `SELECT j.id, j.title, j.description, j.status, j.blind_review, j.hiring_manager_id, j.criteria_json,
              p.full_name AS hiring_manager_name
       FROM jobs j LEFT JOIN people p ON p.id = j.hiring_manager_id AND p.org_id = j.org_id
       WHERE j.id = ? AND j.org_id = ?`,
    )
    .bind(jobId, org.id)
    .first<{
      id: string;
      title: string;
      description: string;
      status: string;
      blind_review: number;
      hiring_manager_id: string | null;
      hiring_manager_name: string | null;
      criteria_json: string;
    }>();
  if (!job) return null;
  const managers = ctx.can.has('hr:jobs.write') ? await hiringManagerOptions(ctx) : [];
  const edit = ctx.can.has('hr:jobs.write')
    ? `<details class="panel"><summary class="panel-head" style="cursor:pointer"><h2>${escHtml(ws.editJob)}</h2></summary><div class="panel-body">${apiForm(
        {
          api: `/v1/orgs/${encodeURIComponent(org.id)}/jobs/${encodeURIComponent(job.id)}`,
          method: 'PATCH',
          submit: text.save,
          error: text.saveFailed,
          inner: `${input('title', text.jobTitle, 'text', `id="edit-job-title" required minlength="2" maxlength="140" value="${escHtml(job.title)}"`)}
          <label class="field"><span>${escHtml(text.description)}</span><textarea id="edit-job-description" name="description" required minlength="10" maxlength="20000" rows="8">${escHtml(job.description)}</textarea></label>
          ${selectWith('hiring_manager_id', ws.hiringManager, managers, job.hiring_manager_id ?? '')}
          <label class="field"><span>${escHtml(ws.criteria)}</span><textarea name="criteria" rows="4" maxlength="800" placeholder="${escHtml(ws.criteriaPlaceholder)}">${escHtml(parseCriteria(job.criteria_json).join('\n'))}</textarea><small class="muted">${escHtml(ws.criteriaHint)}</small></label>
          <label class="check"><input type="checkbox" name="blind_review"${job.blind_review ? ' checked' : ''} /> <span>${escHtml(ws.blindReview)}</span></label>`,
        },
      )}${postingHelpers(ctx, 'edit-job')}</div></details>`
    : '';
  const kit = ctx.ai
    ? panel(
        ws.ai.kitTitle,
        aiHelper({
          id: `kit-${job.id}`,
          title: ws.ai.kitTitle,
          lede: ws.ai.kitLede,
          badge: ws.ai.badge,
          resultLabel: ws.ai.result,
          api: `/v1/orgs/${encodeURIComponent(org.id)}/ai/jobs/${encodeURIComponent(job.id)}/interview-kit`,
          submit: ws.ai.kitSubmit,
          error: text.saveFailed,
          extra: { lang },
          bare: true,
        }),
      )
    : '';
  const cands = await db
    .prepare(
      `SELECT id, full_name, email, phone, linkedin_url, portfolio_url, meet_first_note, stage,
              closure_reason, sla_due_at, last_responded_at, created_at, job_id
       FROM candidates WHERE org_id = ? AND job_id = ? ORDER BY created_at DESC LIMIT 500`,
    )
    .bind(org.id, job.id)
    .all<CandRow>();
  const archived = cands.results.filter((c) => c.stage === 'archived').length;
  const columns = BOARD_STAGES.map((stage) => {
    const list = cands.results
      .filter((c) => c.stage === stage)
      .map((c) => ({
        c: blindName(c, job.blind_review === 1),
        late: (c.sla_due_at ?? Infinity) < ctx.now && stage !== 'hired',
      }))
      .sort((a, b) => Number(b.late) - Number(a.late));
    return `<section class="column" aria-label="${escHtml(stageWord(ctx, stage))}"><h3><span>${escHtml(stageWord(ctx, stage))}</span><span class="muted">${list.length}</span></h3>${list
      .map(
        ({ c, late }) =>
          `<a class="cand${late ? ' late' : ''}" href="${sectionHref('jobs', lang, `&candidate=${encodeURIComponent(c.id)}`)}"><strong>${escHtml(c.full_name)}</strong><small>${escHtml(ws.applied(dateText(lang, c.created_at)))}</small>${
            c.sla_due_at && stage !== 'hired'
              ? `<small class="${late ? 'sla-late' : ''}">${escHtml(late ? ws.lateSince(dateText(lang, c.sla_due_at)) : ws.answerBy(dateText(lang, c.sla_due_at)))}</small>`
              : ''
          }</a>`,
      )
      .join('')}</section>`;
  }).join('');
  return `<p><a href="${sectionHref('jobs', lang)}">${escHtml(text.backToJobs)}</a></p>
    ${pageHead(job.title, job.hiring_manager_name ? `${ws.hiringManagerIs(job.hiring_manager_name)} · ${ws.statusPageNote}` : ws.statusPageNote, status(lbl(ctx, job.status), job.status === 'published' ? 'good' : 'wait'))}
    ${edit}
    <div class="board">${columns}</div>
    ${archived ? `<p class="muted">${escHtml(lbl(ctx, 'archived'))}: ${archived}</p>` : ''}
    ${kit}`;
}

/** Turning Hikmat Assist on or off, with what leaves and what never does. */
async function renderAiSettings(ctx: PageCtx, stepUpCard: string): Promise<string> {
  const { db, org, ws, text } = ctx;
  const month = today(ctx).slice(0, 7);
  const [orgRes, useRes] = await db.batch([
    db.prepare('SELECT ai_enabled FROM orgs WHERE id = ?').bind(org.id),
    db
      .prepare('SELECT COALESCE(SUM(count), 0) AS n FROM ai_usage WHERE org_id = ? AND month = ?')
      .bind(org.id, month),
  ]);
  const enabled = (orgRes?.results[0] as { ai_enabled?: number } | undefined)?.ai_enabled === 1;
  const used = (useRes?.results[0] as { n?: number } | undefined)?.n ?? 0;
  const toggle = ctx.strong
    ? apiForm({
        api: `/v1/orgs/${encodeURIComponent(org.id)}/ai/settings`,
        submit: enabled ? ws.ai.turnOff : ws.ai.turnOn,
        error: text.saveFailed,
        extra: { enabled: !enabled },
        quiet: enabled,
        ...(enabled ? {} : { confirm: ws.ai.confirmOn }),
      })
    : stepUpCard;
  return panel(
    ws.ai.settingsTitle,
    `<p>${status(enabled ? ws.ai.on : ws.ai.off, enabled ? 'good' : undefined)} <span class="muted">${escHtml(ws.ai.usage(used))}</span></p>
     <p class="muted">${escHtml(ws.ai.settingsLede)}</p>
     <p><strong>${escHtml(ws.ai.settingsNever)}</strong></p>
     ${ctx.aiKey ? '' : `<p class="muted">${escHtml(ws.ai.notConfigured)}</p>`}
     ${toggle}`,
  );
}

/** AI help beside a posting form whose fields carry `prefix`-title, -department, -location, -description. */
function postingHelpers(ctx: PageCtx, prefix: string): string {
  if (!ctx.ai) return '';
  const { ws, org, text, lang } = ctx;
  const api = `/v1/orgs/${encodeURIComponent(org.id)}/ai`;
  return `<div class="ai-row">${aiHelper({
    id: `${prefix}-ad`,
    title: ws.ai.jobAdTitle,
    lede: ws.ai.jobAdLede,
    badge: ws.ai.badge,
    resultLabel: ws.ai.result,
    api: `${api}/job-ad`,
    submit: ws.ai.jobAdSubmit,
    error: text.saveFailed,
    include: [`${prefix}-title`, `${prefix}-department`, `${prefix}-location`],
    extra: { lang },
    target: `${prefix}-description`,
    inner: `<label class="field"><span>${escHtml(ws.ai.jobAdNotes)}</span><textarea name="notes" rows="3" maxlength="6000"></textarea></label>`,
  })}${aiHelper({
    id: `${prefix}-inclusive`,
    title: ws.ai.inclusiveTitle,
    lede: ws.ai.inclusiveLede,
    badge: ws.ai.badge,
    resultLabel: ws.ai.result,
    api: `${api}/inclusive-check`,
    submit: ws.ai.inclusiveSubmit,
    error: text.saveFailed,
    include: [`${prefix}-description`],
    extra: { lang },
  })}</div>`;
}

/** One candidate: the application, what was written to them, reviews, notes and the decision. */
export async function renderCandidate(ctx: PageCtx, candidateId: string): Promise<string | null> {
  const { db, org, ws, ops, text, can, lang } = ctx;
  const raw = await db
    .prepare(
      `SELECT c.id, c.full_name, c.email, c.phone, c.linkedin_url, c.portfolio_url, c.meet_first_note,
              c.stage, c.closure_reason, c.sla_due_at, c.last_responded_at, c.created_at, c.job_id,
              j.title AS job_title, j.blind_review, j.criteria_json
       FROM candidates c JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       WHERE c.id = ? AND c.org_id = ?`,
    )
    .bind(candidateId, org.id)
    .first<CandRow & { job_title: string; blind_review: number; criteria_json: string }>();
  if (!raw) return null;
  const cand = blindName(raw, raw.blind_review === 1);
  const criteria = parseCriteria(raw.criteria_json);
  const [msgs, fbs, tps, ivs, team, offs] = await db.batch([
    db
      .prepare(
        'SELECT kind, subject, body, sent_at FROM candidate_messages WHERE org_id = ? AND candidate_id = ? ORDER BY sent_at DESC',
      )
      .bind(org.id, raw.id),
    db
      .prepare(
        `SELECT f.author_id, p.full_name AS author_name, f.stage, f.score, f.recommendation, f.notes,
                f.credit_posture, f.blame_posture, f.correction_response, f.ghiba_restraint, f.ratings_json, f.created_at
         FROM candidate_feedback f LEFT JOIN people p ON p.user_id = f.author_id AND p.org_id = f.org_id
         WHERE f.org_id = ? AND f.candidate_id = ? ORDER BY f.created_at DESC`,
      )
      .bind(org.id, raw.id),
    db
      .prepare(
        'SELECT context, adab_signal, promise_kept, note, created_at FROM firasah_touchpoints WHERE org_id = ? AND candidate_id = ? ORDER BY created_at DESC',
      )
      .bind(org.id, raw.id),
    db
      .prepare(
        `SELECT p.id, p.full_name, p.user_id FROM candidate_interviewers ci
         JOIN people p ON p.id = ci.person_id AND p.org_id = ci.org_id
         WHERE ci.org_id = ? AND ci.candidate_id = ? ORDER BY ci.assigned_at`,
      )
      .bind(org.id, raw.id),
    db
      .prepare(
        "SELECT id, full_name FROM people WHERE org_id = ? AND status != 'terminated' ORDER BY full_name LIMIT 500",
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT id, status, expires_on, start_date, currency, monthly_amount_minor, employment_type, sent_at
         FROM offers WHERE org_id = ? AND candidate_id = ? ORDER BY sent_at DESC`,
      )
      .bind(org.id, raw.id),
  ]);
  const messages = (msgs?.results ?? []) as {
    kind: string;
    subject: string;
    body: string;
    sent_at: number;
  }[];
  const reviews = (fbs?.results ?? []) as Record<string, string | number | null>[];
  const touches = (tps?.results ?? []) as {
    context: string;
    adab_signal: string;
    promise_kept: number | null;
    note: string;
    created_at: number;
  }[];
  const api = `/v1/orgs/${encodeURIComponent(org.id)}/candidates/${encodeURIComponent(raw.id)}`;
  const writer = can.has('hr:candidates.write');
  const open = raw.stage !== 'hired' && raw.stage !== 'archived';
  const canHire =
    can.has('hr:people.write') && (raw.stage === 'interview' || raw.stage === 'offer');
  const late = open && (raw.sla_due_at ?? Infinity) < ctx.now;
  const opt = (k: string) => escHtml(ops.options[k] ?? k);
  const markers = [
    ['credit_posture', CREDIT_POSTURES],
    ['blame_posture', BLAME_POSTURES],
    ['correction_response', CORRECTION_RESPONSES],
    ['ghiba_restraint', GHIBA_RESTRAINTS],
  ] as const;

  const links = [cand.linkedin_url, cand.portfolio_url]
    .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)))
    .map((u) => `<a href="${escHtml(u)}" rel="noopener noreferrer nofollow">${escHtml(u)}</a>`)
    .join('<br />');

  const application = panel(
    ws.application,
    `${cand.meet_first_note ? `<p style="white-space:pre-line">${escHtml(cand.meet_first_note)}</p>` : `<p class="muted">—</p>`}${links ? `<p>${links}</p>` : ''}`,
  );

  const thread = panel(
    ws.messages,
    `${messages.length ? `<ol class="thread">${messages.map((m) => `<li><p class="muted">${dateText(lang, m.sent_at)} · ${escHtml(text.messageKinds[m.kind] ?? m.kind)}</p><strong>${escHtml(m.subject)}</strong><p style="white-space:pre-line;margin:0.3rem 0 0">${escHtml(m.body)}</p></li>`).join('')}</ol>` : `<p class="muted">${escHtml(ws.noMessages)}</p>`}
     ${
       writer && open
         ? `<p class="muted" style="margin:1rem 0 0.4rem">${escHtml(text.reply)}</p>${CANDIDATE_MESSAGE_KINDS.map(
             (k) => {
               const preview = renderCandidateTemplate(k, lang, {
                 orgName: org.name,
                 jobTitle: raw.job_title,
               });
               return `<details><summary>${escHtml(text.messageKinds[k] ?? k)}</summary>
               <p class="muted" style="margin:0.5rem 0 0">${escHtml(ws.replyPreview)}</p>
               <div class="preview"><strong>${escHtml(preview.subject)}</strong>\n\n${escHtml(preview.body)}</div>
               ${apiForm({
                 api: `${api}/respond`,
                 extra: { kind: k, lang },
                 submit: `${ws.sendReply}: ${text.messageKinds[k] ?? k}`,
                 error: text.saveFailed,
                 quiet: true,
                 inner: `<label class="field"><span>${escHtml(ws.personalNote)}</span><textarea id="note-${k}" name="note" rows="3" maxlength="3000"></textarea></label>`,
                 ...(k === 'dignified_closure' ? { confirm: ops.confirmClosure } : {}),
               })}${
                 ctx.ai
                   ? aiHelper({
                       id: `note-ai-${k}`,
                       title: ws.ai.noteTitle,
                       lede: ws.ai.noteLede,
                       badge: ws.ai.badge,
                       resultLabel: ws.ai.result,
                       api: `/v1/orgs/${encodeURIComponent(org.id)}/ai/candidates/${encodeURIComponent(raw.id)}/note`,
                       submit: ws.ai.noteSubmit,
                       error: text.saveFailed,
                       extra: { kind: k, lang },
                       target: `note-${k}`,
                       inner: `<label class="field"><span>${escHtml(ws.ai.noteInput)}</span><textarea name="notes" rows="2" maxlength="2000"></textarea></label>`,
                     })
                   : ''
               }</details>`;
             },
           ).join('')}`
         : ''
     }`,
    { count: messages.length },
  );

  // Independent interviews (WP-42): named interviewers; an interviewer sees the others' reviews
  // only after writing their own.
  const interviewers = (ivs?.results ?? []) as {
    id: string;
    full_name: string;
    user_id: string | null;
  }[];
  const reviewedBy = new Set(reviews.map((f) => String(f.author_id)));
  const isInterviewer = interviewers.some((i) => i.user_id === ctx.userId);
  const othersVisible = mayReadOthersReviews({
    isInterviewer,
    hasReviewed: reviewedBy.has(ctx.userId),
  });
  const visibleReviews = othersVisible
    ? reviews
    : reviews.filter((f) => String(f.author_id) === ctx.userId);
  const ratingWord = (n: number) => ws.ratings[n - 1] ?? String(n);
  const ratingsOf = (f: Record<string, string | number | null>): Record<string, number> => {
    try {
      return JSON.parse(String(f.ratings_json ?? '{}')) as Record<string, number>;
    } catch {
      return {};
    }
  };
  const interviewersPanel = panel(
    ws.interviewers,
    `${
      interviewers.length
        ? `<ul class="rows" style="margin:0 0 0.75rem">${interviewers
            .map(
              (i) =>
                `<li><span class="what"><strong>${escHtml(i.full_name)}</strong></span>${status(
                  i.user_id && reviewedBy.has(i.user_id) ? ws.reviewed : ws.reviewWaiting,
                  i.user_id && reviewedBy.has(i.user_id) ? 'good' : 'wait',
                )}${
                  writer
                    ? apiForm({
                        api: `${api}/interviewers/${encodeURIComponent(i.id)}`,
                        method: 'DELETE',
                        submit: ws.removeInterviewer,
                        error: text.saveFailed,
                        quiet: true,
                      })
                    : ''
                }</li>`,
            )
            .join('')}</ul>`
        : `<p class="muted">${escHtml(ws.noInterviewers)}</p>`
    }${
      writer && open
        ? apiForm({
            api: `${api}/interviewers`,
            submit: ws.addInterviewer,
            error: text.saveFailed,
            quiet: true,
            inner: select(
              'person_id',
              ws.interviewer,
              ((team?.results ?? []) as { id: string; full_name: string }[])
                .filter((p) => !interviewers.some((i) => i.id === p.id))
                .map((p): [string, string] => [p.id, p.full_name]),
            ),
          })
        : ''
    }<p class="muted">${escHtml(ws.independentNote)}</p>`,
  );
  const spread =
    othersVisible && criteria.length && reviews.length
      ? `<div class="notice" style="margin-bottom:0.75rem"><strong>${escHtml(ws.spreadTitle)}</strong>${ratingSpread(
          criteria,
          reviews.map(ratingsOf),
        )
          .map(
            (r) =>
              `<p style="margin:0.3rem 0 0">${escHtml(r.criterion)}: <span class="muted">${
                r.rated
                  ? r.counts
                      .flatMap((n, i) => (n ? [`${escHtml(ratingWord(i + 1))} ×${n}`] : []))
                      .join(' · ')
                  : '—'
              }</span></p>`,
          )
          .join('')}</div>`
      : '';

  const reviewList = visibleReviews
    .map(
      (
        f,
      ) => `<div class="notice" style="margin-bottom:0.5rem"><strong>${opt(`recommendation.${String(f.recommendation)}`)}</strong> · ${Number(f.score)}/5 · <span class="muted">${f.author_name ? `${escHtml(String(f.author_name))} · ` : ''}${escHtml(stageWord(ctx, String(f.stage)))} · ${dateText(lang, Number(f.created_at))}</span>
        ${Object.entries(ratingsOf(f))
          .map(
            ([k, v]) =>
              `<p class="muted" style="margin:0.3rem 0 0">${escHtml(k)}: ${escHtml(ratingWord(v))}</p>`,
          )
          .join('')}
        ${f.notes ? `<p style="white-space:pre-line;margin:0.4rem 0 0">${escHtml(String(f.notes))}</p>` : ''}
        <p class="muted" style="margin:0.4rem 0 0">${markers.flatMap(([k]) => (f[k] ? [opt(`${k}.${String(f[k])}`)] : [])).join(' · ')}</p></div>`,
    )
    .join('');
  const reviewForm =
    (writer || isInterviewer) && !reviewedBy.has(ctx.userId)
      ? `<details${reviews.length && !isInterviewer ? '' : ' open'}><summary>${escHtml(ops.writeReview)}</summary>${apiForm(
          {
            api: `${api}/feedback`,
            submit: ops.writeReview,
            error: text.saveFailed,
            number: 'score',
            extra: {
              stage: raw.stage === 'archived' || raw.stage === 'hired' ? 'interview' : raw.stage,
            },
            quiet: canHire,
            inner: `<div class="row">${select(
              'recommendation',
              ops.recommendation,
              (['strong_yes', 'yes', 'neutral', 'no', 'strong_no'] as const).map(
                (k): [string, string] => [k, ops.options[`recommendation.${k}`] ?? k],
              ),
            )}${input('score', ops.score, 'number', 'required min="1" max="5" step="1"')}</div>
          ${
            criteria.length
              ? `<p class="muted">${escHtml(ws.rateCriteria)}</p><div class="row">${criteria
                  .map((cr, i) =>
                    selectWith(
                      `r_${i}`,
                      cr,
                      [
                        ['', '—'],
                        ...[1, 2, 3, 4].map((n): [string, string] => [String(n), ratingWord(n)]),
                      ],
                      '',
                    ),
                  )
                  .join('')}</div>`
              : ''
          }
          <label class="field"><span>${escHtml(ops.notes)}</span><textarea name="notes" maxlength="5000" rows="3"></textarea></label>
          <p class="muted">${escHtml(ops.observationsHint)}</p>
          <div class="row">${markers.map(([k, values]) => selectWith(k, ops.markers[k], [['', '—'], ...values.map((v): [string, string] => [v, ops.options[`${k}.${v}`] ?? v])], '')).join('')}</div>`,
          },
        )}</details>`
      : '';
  // Written offers (WP-43): pay is shown to organization admins only.
  const ot = offerText(lang);
  const admin = can.has('hr:org.admin');
  const offers = (offs?.results ?? []) as {
    id: string;
    status: string;
    expires_on: string;
    start_date: string;
    currency: string;
    monthly_amount_minor: number;
    employment_type: string;
    sent_at: number;
  }[];
  const todayIso = today(ctx);
  const openOffer = offers.find((o) => o.status === 'sent' && o.expires_on >= todayIso);
  const offerList = offers
    .map((o) => {
      const shown = o.status === 'sent' && o.expires_on < todayIso ? 'expired' : o.status;
      return `<div class="notice" style="margin-bottom:0.5rem"><strong>${escHtml(ot.statuses[shown] ?? shown)}</strong> · <span class="muted">${day(o.sent_at)}${
        admin
          ? ` · ${escHtml(formatMoney(o.monthly_amount_minor, o.currency, lang))} · ${escHtml(ot.employmentTypes[o.employment_type] ?? o.employment_type)} · ${escHtml(ot.rows.start)}: ${escHtml(dateText(lang, o.start_date))}`
          : ''
      }${shown === 'sent' ? ` · ${escHtml(ot.expiresOn(dateText(lang, o.expires_on)))}` : ''}</span>${
        admin && shown === 'sent'
          ? `<details><summary>${escHtml(ot.withdraw)}</summary>${apiForm({
              api: `/v1/orgs/${encodeURIComponent(org.id)}/offers/${encodeURIComponent(o.id)}/withdraw`,
              submit: ot.withdraw,
              error: text.saveFailed,
              quiet: true,
              confirm: ot.confirmWithdraw,
              inner: `<label class="field"><span>${escHtml(ot.withdrawNote)}</span><textarea name="note" rows="2" maxlength="2000"></textarea></label>`,
            })}</details>`
          : ''
      }</div>`;
    })
    .join('');
  const offerForm =
    admin && !openOffer && (raw.stage === 'interview' || raw.stage === 'offer')
      ? `<details${offers.length ? '' : ''}><summary>${escHtml(ot.make)}</summary><p class="muted">${escHtml(ot.makeLede)}</p>${apiForm(
          {
            api: `${api}/offers`,
            submit: ot.send,
            error: text.saveFailed,
            confirm: ot.confirmSend,
            number: 'monthly_amount,payment_day,expires_in_days',
            inner: `<div class="row">${input('start_date', ot.startDate, 'date', `required min="${todayIso}"`)}${select(
              'employment_type',
              ot.employment,
              Object.entries(ot.employmentTypes),
            )}</div>
          <div class="row">${input('monthly_amount', ot.monthly, 'number', 'required min="1" step="0.01"')}${select(
            'currency',
            ot.currency,
            [
              ['TRY', 'TRY'],
              ['EUR', 'EUR'],
              ['USD', 'USD'],
              ['GBP', 'GBP'],
            ],
          )}</div>
          <div class="row">${input('payment_day', ot.paymentDay, 'number', 'required min="1" max="28" value="1"')}${input('expires_in_days', ot.expiresIn, 'number', 'required min="3" max="30" value="7"')}</div>
          <label class="field"><span>${escHtml(ot.promises)}</span><textarea name="promises" rows="4" maxlength="3000"></textarea><small class="muted">${escHtml(ot.promisesHint)}</small></label>`,
          },
        )}</details>`
      : '';
  const offersPanel =
    offers.length || offerForm
      ? panel(ot.heading, `${offerList}${offerForm}`, { count: offers.length })
      : '';

  const hiddenNote =
    !othersVisible && reviews.length > visibleReviews.length
      ? `<p class="notice">${escHtml(ws.reviewsHidden(reviews.length - visibleReviews.length))}</p>`
      : '';
  const reviewsPanel = panel(
    ops.feedback,
    `${hiddenNote}${spread}${reviewList || (hiddenNote ? '' : `<p class="muted">${escHtml(text.nothingYet)}</p>`)}${reviewForm}`,
    { count: reviews.length },
  );

  const touchList = touches
    .map(
      (t) =>
        `<li><span class="ico" aria-hidden="true">·</span><div class="what"><strong>${opt(`context.${t.context}`)}</strong><small>${opt(`adab_signal.${t.adab_signal}`)}${t.promise_kept === null ? '' : ` · ${escHtml(ops.promiseKept)} ${escHtml(t.promise_kept ? text.yes : text.notYet)}`}${t.note ? ` · ${escHtml(t.note)}` : ''}</small></div><span class="end">${day(t.created_at)}</span></li>`,
    )
    .join('');
  const touchForm = writer
    ? `<div class="panel-body"><details><summary>${escHtml(ops.addTouchpoint)}</summary>${apiForm({
        api: `${api}/touchpoints`,
        submit: text.save,
        error: text.saveFailed,
        bool: 'promise_kept',
        quiet: true,
        inner: `<div class="row">${select(
          'context',
          ops.context,
          TOUCHPOINT_CONTEXTS.map((v): [string, string] => [v, ops.options[`context.${v}`] ?? v]),
        )}${select(
          'adab_signal',
          ops.adabSignal,
          ADAB_SIGNALS.map((v): [string, string] => [v, ops.options[`adab_signal.${v}`] ?? v]),
        )}${selectWith(
          'promise_kept',
          ops.promiseKept,
          [
            ['', ops.notApplicable],
            ['true', text.yes],
            ['false', text.notYet],
          ],
          '',
        )}</div>
          ${textarea('note', ops.notes, 2)}`,
      })}</details></div>`
    : '';
  const touchPanel = panel(
    ws.touchpoints,
    `${touchList ? `<ul class="rows">${touchList}</ul>` : ''}${touchForm || (touchList ? '' : `<div class="panel-body"><p class="muted">${escHtml(text.nothingYet)}</p></div>`)}`,
    { flush: true, count: touches.length },
  );

  // Shura mirror: every reviewer's observations side by side, counted, never scored.
  const mirrorRows = markers
    .map(([k, values]) => {
      const counts = values
        .map((v) => ({ v, n: reviews.filter((r) => r[k] === v).length }))
        .filter((x) => x.n > 0);
      return counts.length
        ? `<dt>${escHtml(ops.markers[k])}</dt><dd>${counts.map((x) => `${opt(`${k}.${x.v}`)} (${x.n})`).join(' · ')}</dd>`
        : '';
    })
    .join('');
  const mirror = mirrorRows
    ? panel(
        ws.mirror,
        `<p class="muted">${escHtml(ws.mirrorLede)}</p><dl class="facts">${mirrorRows}</dl>`,
      )
    : '';

  const moves = writer
    ? BOARD_STAGES.filter(
        (st) => st !== raw.stage && st !== 'hired' && canTransitionCandidateStage(raw.stage, st),
      )
        .map((st) =>
          apiForm({
            api: `${api}/stage`,
            extra: { stage: st },
            submit: stageWord(ctx, st),
            error: text.saveFailed,
            quiet: true,
          }),
        )
        .join('')
    : '';
  const hireForm = apiForm({
    api: `${api}/hire`,
    submit: ws.hire,
    error: text.saveFailed,
    redirect: sectionHref('people', lang),
    inner: input('start_date', text.startDate, 'date'),
    // With offers available, hiring directly is the quiet second way.
    quiet: can.has('hr:org.admin'),
  });
  const hire = canHire
    ? `<hr style="border:none;border-top:1px solid var(--rule);margin:1rem 0" />${
        can.has('hr:org.admin')
          ? `<details><summary>${escHtml(ws.hireWithoutOffer)}</summary><p class="muted">${escHtml(ws.hireWithoutOfferHint)}</p>${hireForm}</details>`
          : `<p class="muted">${escHtml(ws.hireLede)}</p>${hireForm}`
      }`
    : '';
  const erase =
    can.has('hr:org.admin') && ctx.strong
      ? `<hr style="border:none;border-top:1px solid var(--rule);margin:1rem 0" />${apiForm({
          api,
          method: 'DELETE',
          submit: ws.erase,
          error: text.saveFailed,
          danger: true,
          confirm: ws.eraseConfirm,
          redirect: sectionHref('jobs', lang, `&job=${encodeURIComponent(raw.job_id)}`),
        })}`
      : '';
  const stageTone =
    raw.stage === 'hired' ? 'good' : raw.stage === 'archived' ? undefined : late ? 'late' : 'wait';
  const aside = panel(
    ws.candidate,
    `<p>${status(raw.closure_reason === 'withdrawn' ? lbl(ctx, 'cancelled') : stageWord(ctx, raw.stage), stageTone)}</p>
     <dl class="facts"><dt>${escHtml(ws.nav.jobs)}</dt><dd><a href="${sectionHref('jobs', lang, `&job=${encodeURIComponent(raw.job_id)}`)}">${escHtml(raw.job_title)}</a></dd>
       <dt>${escHtml(text.email)}</dt><dd>${escHtml(cand.email)}</dd>
       ${cand.phone ? `<dt>Tel</dt><dd>${escHtml(cand.phone)}</dd>` : ''}
       <dt>${escHtml(ws.application)}</dt><dd>${dateText(lang, raw.created_at)}</dd>
       ${open && raw.sla_due_at ? `<dt>${escHtml(ws.answerDue)}</dt><dd class="${late ? 'sla-late' : ''}">${escHtml(late ? ws.lateSince(dateText(lang, raw.sla_due_at)) : dateText(lang, raw.sla_due_at))}</dd>` : ''}
     </dl>
     ${moves ? `<p class="muted" style="margin:1rem 0 0.4rem">${escHtml(text.moveTo)}</p><div class="inline-forms" style="margin-top:0">${moves}</div>` : ''}
     ${hire}${erase}`,
    { current: true },
  );

  return `<p><a href="${sectionHref('jobs', lang, `&job=${encodeURIComponent(raw.job_id)}`)}">← ${escHtml(raw.job_title)}</a></p>
    ${pageHead(cand.full_name, ws.statusPageNote)}
    <div class="split"><div>${application}${thread}${interviewersPanel}${reviewsPanel}${offersPanel}${mirror}${touchPanel}</div><aside>${aside}</aside></div>`;
}

// ---------------------------------------------------------------------------------------------
// Time off

/** A month of the team's time off, and the leave this person decides. */
export async function renderTimeOff(ctx: PageCtx, month: string | undefined): Promise<string> {
  const { db, org, ws, text, can, userId, lang } = ctx;
  const approver = can.has('hr:leave.approve');
  const steward = can.has('hr:people.write');
  const m = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : today(ctx).slice(0, 7);
  const bounds = monthBounds(m);
  const [peopleRes, leaveRes, holRes] = await db.batch([
    db
      .prepare(
        `SELECT p.id, p.full_name, p.user_id, m.user_id AS manager_user_id FROM people p
         LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
         WHERE p.org_id = ? AND p.status != 'terminated' ORDER BY p.full_name LIMIT 300`,
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT lr.id, lr.person_id, lr.start_date, lr.end_date, lr.days, lr.status, lr.reason, lp.name AS policy, lp.leave_type
         FROM leave_requests lr JOIN leave_policies lp ON lp.id = lr.policy_id AND lp.org_id = lr.org_id
         WHERE lr.org_id = ? AND lr.status IN ('approved', 'pending') AND lr.start_date <= ? AND lr.end_date >= ?`,
      )
      .bind(org.id, bounds.last, bounds.first),
    db
      .prepare('SELECT date, name FROM org_holidays WHERE org_id = ? AND date >= ? AND date <= ?')
      .bind(org.id, bounds.first, bounds.last),
  ]);
  const people = (peopleRes?.results ?? []) as {
    id: string;
    full_name: string;
    user_id: string | null;
    manager_user_id: string | null;
  }[];
  const leave = (leaveRes?.results ?? []) as {
    id: string;
    person_id: string;
    start_date: string;
    end_date: string;
    days: number;
    status: string;
    reason: string;
    policy: string;
    leave_type: string;
  }[];
  const holidays = new Map(
    ((holRes?.results ?? []) as { date: string; name: string }[]).map((h) => [h.date, h.name]),
  );
  const myIds = new Set(people.filter((p) => p.user_id === userId).map((p) => p.id));
  const days: string[] = [];
  for (let d = bounds.first; d <= bounds.last; d = addDays(d, 1)) days.push(d);
  const t = today(ctx);
  const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
  const weekday = (d: string) =>
    new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'tr-TR', {
      weekday: 'narrow',
      timeZone: 'UTC',
    }).format(new Date(`${d}T00:00:00Z`));

  // Others see who is away, never why; pending requests only to approvers and the person.
  const head = `<tr><th class="who" scope="col"></th>${days.map((d) => `<th scope="col" class="${dow(d) === 0 || dow(d) === 6 ? 'weekend' : ''}${d === t ? ' today' : ''}" title="${escHtml(holidays.get(d) ?? '')}">${Number(d.slice(8))}<br /><span style="font-weight:400">${escHtml(weekday(d))}</span></th>`).join('')}</tr>`;
  const body = people
    .map((p) => {
      const mine = leave.filter(
        (l) => l.person_id === p.id && (l.status === 'approved' || approver || myIds.has(p.id)),
      );
      const cells = days
        .map((d) => {
          const hit = mine.find((l) => l.start_date <= d && l.end_date >= d);
          const we = dow(d) === 0 || dow(d) === 6;
          const cls = [
            we
              ? 'weekend'
              : holidays.has(d)
                ? 'holiday'
                : hit
                  ? hit.status === 'approved'
                    ? 'away'
                    : 'pending'
                  : '',
            d === t ? 'today' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const title =
            holidays.get(d) ??
            (hit && !we
              ? approver || myIds.has(p.id)
                ? `${hit.policy} · ${lbl(ctx, hit.status)}`
                : ws.legendAway
              : '');
          return `<td class="${cls}"${title ? ` title="${escHtml(title)}"` : ''}></td>`;
        })
        .join('');
      return `<tr><th class="who" scope="row">${escHtml(p.full_name)}</th>${cells}</tr>`;
    })
    .join('');
  const prev = addDays(bounds.first, -1).slice(0, 7);
  const next = addDays(bounds.last, 1).slice(0, 7);
  const monthName = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'tr-TR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${bounds.first}T00:00:00Z`));
  const calendar = panel(
    `${ws.teamCalendar} · ${monthName}`,
    `<div class="cal-wrap"><table class="cal"><thead>${head}</thead><tbody>${body}</tbody></table></div>
     <div class="legend"><span><i style="background:var(--orange)"></i>${escHtml(ws.legendAway)}</span><span><i style="background:repeating-linear-gradient(45deg,var(--wait-tint),var(--wait-tint) 3px,transparent 3px,transparent 6px)"></i>${escHtml(ws.legendPending)}</span><span><i style="background:var(--info-tint)"></i>${escHtml(ws.legendHoliday)}</span><span><i style="background:var(--surface-2)"></i>${escHtml(ws.legendWeekend)}</span></div>`,
    {
      tools: `<span class="page-actions"><a href="${sectionHref('leave', lang, `&month=${prev}`)}">${escHtml(ws.prevMonth)}</a><a href="${sectionHref('leave', lang, `&month=${next}`)}">${escHtml(ws.nextMonth)}</a></span>`,
    },
  );

  // Leave this person decides (their reports', or anyone's for a steward), never their own.
  const pending = approver
    ? await db
        .prepare(
          `SELECT lr.id, lr.start_date, lr.end_date, lr.days, lr.reason, lp.name AS policy, p.full_name, p.user_id, m.user_id AS manager_user_id
           FROM leave_requests lr
           JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
           JOIN leave_policies lp ON lp.id = lr.policy_id AND lp.org_id = lr.org_id
           LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
           WHERE lr.org_id = ? AND lr.status = 'pending' ORDER BY lr.start_date ASC LIMIT 100`,
        )
        .bind(org.id)
        .all<{
          id: string;
          start_date: string;
          end_date: string;
          days: number;
          reason: string;
          policy: string;
          full_name: string;
          user_id: string | null;
          manager_user_id: string | null;
        }>()
    : { results: [] };
  const decide = pending.results.filter(
    (l) => l.user_id !== userId && (steward || l.manager_user_id === userId),
  );
  const api = `/v1/orgs/${encodeURIComponent(org.id)}/leave/requests`;
  const decisions = approver
    ? panel(
        ws.toDecide,
        decide.length
          ? `<ul class="rows">${decide
              .map(
                (
                  l,
                  i,
                ) => `<li><span class="ico wait" aria-hidden="true">İ</span><div class="what"><strong>${escHtml(l.full_name)}</strong><small>${escHtml(l.policy)} · ${escHtml(dateText(lang, l.start_date))} → ${escHtml(dateText(lang, l.end_date))} (${l.days})${l.reason ? ` · ${escHtml(l.reason)}` : ''}</small></div>
                <span class="end inline-forms" style="margin:0">${apiForm({ api: `${api}/${encodeURIComponent(l.id)}/decision`, extra: { decision: 'approved' }, submit: text.approve, error: text.saveFailed, quiet: i > 0 })}${apiForm({ api: `${api}/${encodeURIComponent(l.id)}/decision`, extra: { decision: 'rejected' }, submit: text.reject, error: text.saveFailed, quiet: true })}</span></li>`,
              )
              .join('')}</ul>`
          : `<div class="panel-body"><p class="muted">${escHtml(ws.nothingWaiting)}</p></div>`,
        { flush: true, count: decide.length, current: decide.length > 0 },
      )
    : '';
  // Asking for leave, right here, for whoever has a record of their own.
  const mine = people.find((p) => p.user_id === userId);
  let ask = '';
  if (mine && can.has('hr:leave.write')) {
    const policies = await db
      .prepare('SELECT id, name FROM leave_policies WHERE org_id = ? ORDER BY name')
      .bind(org.id)
      .all<{ id: string; name: string }>();
    if (policies.results.length) {
      ask = `<details class="panel"><summary class="panel-head" style="cursor:pointer"><h2>${escHtml(text.requestLeave)}</h2></summary><div class="panel-body">${apiForm(
        {
          api: `/v1/orgs/${encodeURIComponent(org.id)}/leave/requests`,
          extra: { person_id: mine.id },
          submit: text.requestLeave,
          error: text.saveFailed,
          inner: `${select(
            'policy_id',
            text.leaveType,
            policies.results.map((p): [string, string] => [p.id, p.name]),
          )}
          <div class="row">${input('start_date', text.from, 'date')}${input('end_date', text.to, 'date')}</div>
          ${textarea('reason', text.reason, 2)}`,
        },
      )}</div></details>`;
    }
  }
  return `${pageHead(ws.nav.leave, ws.leaveLede)}${decisions}${ask}${calendar}`;
}

// ---------------------------------------------------------------------------------------------
// Settings

/** The organization's HR settings, leave types and holidays. */
export async function renderSettings(ctx: PageCtx, stepUpCard: string): Promise<string> {
  const { db, org, ws, text, can } = ctx;
  const api = `/v1/orgs/${encodeURIComponent(org.id)}`;
  const [orgRes, polRes, holRes] = await db.batch([
    db
      .prepare(
        'SELECT response_sla_days, blind_review_default, retention_days, publish_promises FROM orgs WHERE id = ?',
      )
      .bind(org.id),
    db
      .prepare(
        'SELECT name, leave_type, annual_days FROM leave_policies WHERE org_id = ? ORDER BY name',
      )
      .bind(org.id),
    db
      .prepare(
        'SELECT date, name, kind FROM org_holidays WHERE org_id = ? AND date >= ? ORDER BY date LIMIT 30',
      )
      // The coming twelve months: past holidays need no setting.
      .bind(org.id, today(ctx)),
  ]);
  const o = ((orgRes?.results ?? [])[0] ?? {}) as {
    response_sla_days?: number;
    blind_review_default?: number;
    retention_days?: number;
    publish_promises?: number;
  };
  const orgSettings = can.has('hr:org.admin')
    ? ctx.strong
      ? panel(
          ws.nav.settings,
          apiForm({
            api: `${api}/settings`,
            method: 'PATCH',
            submit: text.save,
            error: text.saveFailed,
            number: 'response_sla_days,retention_days',
            inner: `<div class="row">${input('response_sla_days', ws.responseDays, 'number', `required min="1" max="30" value="${o.response_sla_days ?? 7}"`)}${input('retention_days', ws.retentionDays, 'number', `required min="30" max="3650" value="${o.retention_days ?? 365}"`)}</div>
              <label class="check"><input type="checkbox" name="blind_review_default"${o.blind_review_default ? ' checked' : ''} /> <span>${escHtml(ws.blindDefault)}</span></label>
              <label class="check"><input type="checkbox" name="publish_promises"${o.publish_promises ? ' checked' : ''} /> <span>${escHtml(ws.publishPromises)}</span></label>`,
          }),
          {
            current: true,
            foot: `<p class="muted" style="margin:0 0 0.4rem">${escHtml(ws.exportAllLede)}</p><a href="${api}/export" download>${escHtml(ws.exportAll)}</a>`,
          },
        )
      : stepUpCard
    : '';
  const aiPanel = can.has('hr:org.admin') ? await renderAiSettings(ctx, stepUpCard) : '';
  const approver = can.has('hr:leave.approve');
  const policies = (polRes?.results ?? []) as {
    name: string;
    leave_type: string;
    annual_days: number;
  }[];
  const policyPanel = panel(
    text.policies,
    `${policies.map((p) => `<p>${escHtml(p.name)} ${status(lbl(ctx, p.leave_type))} <span class="muted">${p.annual_days}</span></p>`).join('') || `<p class="muted">${escHtml(text.noPolicies)}</p>`}
     ${
       approver
         ? `<details><summary>${escHtml(text.addPolicy)}</summary>${apiForm({
             api: `${api}/leave/policies`,
             submit: text.save,
             error: text.saveFailed,
             number: 'annual_days',
             quiet: true,
             inner: `<div class="row">${input('name', text.policyName, 'text', 'required minlength="2" maxlength="80"')}${select(
               'leave_type',
               text.leaveType,
               (['annual', 'sick', 'parental', 'unpaid', 'other'] as const).map(
                 (k): [string, string] => [k, lbl(ctx, k)],
               ),
             )}${input('annual_days', text.annualDays, 'number', 'required min="0" max="365" step="0.5"')}</div>`,
           })}</details>`
         : ''
     }`,
    { count: policies.length },
  );
  const hols = (holRes?.results ?? []) as {
    date: string;
    name: string;
    kind: 'religious_eid' | 'national' | 'company';
  }[];
  const holidayPanel = panel(
    ws.holidays,
    `<ul class="rows" style="margin:-1rem -1.1rem 0">${hols.map((h) => `<li><span class="ico info" aria-hidden="true">${escHtml(h.date.slice(8))}</span><div class="what"><strong>${escHtml(h.name)}</strong><small>${escHtml(dateText(ctx.lang, h.date))} · ${escHtml(ws.holidayKinds[h.kind])}</small></div></li>`).join('')}</ul>
     ${
       approver
         ? `<details style="margin-top:1rem"><summary>${escHtml(ws.addHoliday)}</summary>${apiForm({
             api: `${api}/leave/holidays`,
             submit: text.save,
             error: text.saveFailed,
             quiet: true,
             inner: `<div class="row">${input('date', ws.holidayDate, 'date')}${input('name', ws.holidayName, 'text', 'required minlength="2" maxlength="120"')}${select(
               'kind',
               ws.holidayKind,
               (['religious_eid', 'national', 'company'] as const).map((k): [string, string] => [
                 k,
                 ws.holidayKinds[k],
               ]),
             )}</div>`,
           })}${apiForm({ api: `${api}/leave/holidays/seed-tr`, submit: text.seedHolidays, error: text.saveFailed, quiet: true })}</details>`
         : ''
     }`,
    { count: hols.length },
  );
  return `${pageHead(ws.nav.settings, ws.settingsLede)}${orgSettings}${aiPanel}<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(20rem,1fr));align-items:start">${policyPanel}${holidayPanel}</div>`;
}

// ---------------------------------------------------------------------------------------------
// Audit

export async function renderAudit(ctx: PageCtx): Promise<string> {
  const { db, org, ws } = ctx;
  const [chain, logs] = await Promise.all([
    verifyAuditChain(db, org.id),
    db
      .prepare(
        'SELECT seq, at, actor_type, actor_id, action, target_type, target_id FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 200',
      )
      .bind(org.id)
      .all<{
        seq: number;
        at: number;
        actor_type: string;
        actor_id: string;
        action: string;
        target_type: string;
        target_id: string;
      }>(),
  ]);
  const table = `<div style="overflow-x:auto"><table class="data"><thead><tr><th class="num">#</th><th>${escHtml(ws.auditCols.date)}</th><th>${escHtml(ws.auditCols.action)}</th><th>${escHtml(ws.auditCols.target)}</th><th>${escHtml(ws.auditCols.actor)}</th></tr></thead><tbody>${logs.results
    .map(
      (l) =>
        `<tr><td class="num">${l.seq}</td><td class="num">${day(l.at)}</td><td class="mono">${escHtml(l.action)}</td><td class="mono">${escHtml(l.target_type)}:${escHtml(l.target_id)}</td><td class="mono">${escHtml(l.actor_type)}</td></tr>`,
    )
    .join('')}</tbody></table></div>`;
  return `${pageHead(ws.nav.audit, ws.auditLede, status(chain.valid ? ws.chainOk(chain.count) : ws.chainBroken, chain.valid ? 'good' : 'late'))}${panel(ws.nav.audit, table, { flush: true, count: logs.results.length })}`;
}

// ---------------------------------------------------------------------------------------------
// Promise report (WP-28)

/** The period the report looks back over, and how quickly a leave request is promised a decision. */
export const REPORT_WINDOW_DAYS = 90;
export const LEAVE_DECISION_DAYS = 3;

/** Organization-level promise keeping: counts and medians only, never a person's name or score. */
export async function renderReport(ctx: PageCtx): Promise<string> {
  const { db, org, ws, now } = ctx;
  const r = ws.report;
  const since = now - REPORT_WINDOW_DAYS * 86_400;
  // A 90-day check-in falls in the window only for people who started up to 180 days ago.
  const startedSince = new Date((since - 90 * 86_400) * 1000).toISOString().slice(0, 10);
  const [orgRow, cands, closures, starters, held, verdicts, covenants, leave] = await db.batch([
    db.prepare('SELECT response_sla_days FROM orgs WHERE id = ?').bind(org.id),
    db
      .prepare(
        `SELECT c.created_at, c.stage,
                (SELECT MIN(m.sent_at) FROM candidate_messages m
                  WHERE m.org_id = c.org_id AND m.candidate_id = c.id) AS first_answer
         FROM candidates c
         WHERE c.org_id = ? AND (c.created_at >= ? OR c.stage NOT IN ('hired', 'archived'))`,
      )
      .bind(org.id, since),
    db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM candidate_messages m
                         WHERE m.org_id = c.org_id AND m.candidate_id = c.id
                           AND m.kind = 'dignified_closure') AS with_message
         FROM candidates c WHERE c.org_id = ? AND c.stage = 'archived' AND c.updated_at >= ?`,
      )
      .bind(org.id, since),
    db
      .prepare(
        "SELECT id, start_date FROM people WHERE org_id = ? AND status != 'terminated' AND start_date >= ?",
      )
      .bind(org.id, startedSince),
    db
      .prepare(
        `SELECT person_id, milestone, MIN(created_at) AS at FROM shura_checkins
         WHERE org_id = ? AND milestone != 'periodic' GROUP BY person_id, milestone`,
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT person_org_kept_promises AS org_kept_promises FROM shura_checkins
         WHERE org_id = ? AND created_at >= ? AND person_responded_at IS NOT NULL`,
      )
      .bind(org.id, since),
    db
      .prepare(
        'SELECT manager_acknowledged_at, person_acknowledged_at FROM amanah_covenants WHERE org_id = ?',
      )
      .bind(org.id),
    db
      .prepare(
        `SELECT created_at, reviewed_at, status FROM leave_requests
         WHERE org_id = ? AND status != 'cancelled' AND (created_at >= ? OR status = 'pending')`,
      )
      .bind(org.id, since),
  ]);
  const slaDays =
    (orgRow?.results[0] as { response_sla_days?: number } | undefined)?.response_sla_days ?? 7;
  const heldAt = new Map(
    (held?.results as { person_id: string; milestone: string; at: number }[]).map((h) => [
      `${h.person_id}:${h.milestone}`,
      new Date(h.at * 1000).toISOString().slice(0, 10),
    ]),
  );
  const report = buildPromiseReport({
    now,
    windowDays: REPORT_WINDOW_DAYS,
    slaDays,
    leaveDecisionDays: LEAVE_DECISION_DAYS,
    candidates: (
      cands?.results as { created_at: number; stage: string; first_answer: number | null }[]
    ).map((c) => ({
      createdAt: c.created_at,
      firstAnswerAt: c.first_answer,
      open: c.stage !== 'hired' && c.stage !== 'archived',
    })),
    closures: (closures?.results as { with_message: number }[]).map((c) => ({
      withMessage: c.with_message === 1,
    })),
    checkins: (starters?.results as { id: string; start_date: string }[]).flatMap((p) =>
      milestoneDueDates(p.start_date).map((m) => ({
        due: m.due,
        heldOn: heldAt.get(`${p.id}:${m.milestone}`) ?? null,
      })),
    ),
    checkinVerdicts: (verdicts?.results as { org_kept_promises: number }[]).map((v) => ({
      orgKept: v.org_kept_promises === 1,
    })),
    covenants: (
      covenants?.results as {
        manager_acknowledged_at: number | null;
        person_acknowledged_at: number | null;
      }[]
    ).map((c) => ({
      manager: c.manager_acknowledged_at !== null,
      person: c.person_acknowledged_at !== null,
    })),
    leave: (
      leave?.results as { created_at: number; reviewed_at: number | null; status: string }[]
    ).map((l) => ({
      createdAt: l.created_at,
      decidedAt: l.status === 'pending' ? null : l.reviewed_at,
    })),
  });

  const kept = (label: string, x: Ratio): Stat => ({
    label,
    value: x.percent === null ? '—' : `%${x.percent}`,
    note: x.percent === null ? r.nothingToKeep : r.outOf(x.kept, x.of),
    tone:
      x.percent === null ? undefined : x.percent >= 90 ? 'good' : x.percent >= 70 ? 'wait' : 'late',
  });
  const owed = (label: string, n: number, href?: string): Stat => ({
    label,
    value: n,
    tone: n > 0 ? 'late' : 'good',
    href: n > 0 ? href : undefined,
  });
  const median = (label: string, d: number | null): Stat => ({
    label,
    value: d === null ? '—' : r.days(d),
  });

  return `${pageHead(ws.nav.report, r.lede(REPORT_WINDOW_DAYS))}
  ${panel(
    r.candidatesHeading,
    stats([
      kept(r.answeredInTime(slaDays), report.candidates.answeredInTime),
      median(r.medianAnswer, report.candidates.medianDaysToAnswer),
      owed(r.waitingPastSla, report.candidates.waitingPastSla, sectionHref('jobs', ctx.lang)),
      kept(r.closures, report.closuresWithMessage),
    ]),
  )}
  ${panel(
    r.peopleHeading,
    stats([
      kept(r.checkinsOnTime, report.checkinsOnTime),
      kept(r.promisesKeptSaid, report.promisesKeptSaid),
      kept(r.covenantsMutual, report.covenantsMutual),
    ]),
  )}
  ${panel(
    r.leaveHeading,
    stats([
      kept(r.leaveInTime(LEAVE_DECISION_DAYS), report.leave.decidedInTime),
      median(r.medianDecide, report.leave.medianDaysToDecide),
      owed(
        r.waitingTooLong(LEAVE_DECISION_DAYS),
        report.leave.waitingTooLong,
        sectionHref('leave', ctx.lang),
      ),
    ]),
  )}
  <p class="muted">${escHtml(r.howCounted)}</p>`;
}

// ---------------------------------------------------------------------------------------------
// People

/** The directory, grouped by department, with search and the check-ins owed. */
export async function renderPeople(ctx: PageCtx, addPersonForm: string): Promise<string> {
  const { db, org, ws, text, can, userId, lang } = ctx;
  const [rowsRes, checkinsRes] = await db.batch([
    db
      .prepare(
        `SELECT p.id, p.full_name, p.title, p.department, p.status, p.start_date, m.user_id AS manager_user_id
         FROM people p LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
         WHERE p.org_id = ? ORDER BY p.department, p.full_name LIMIT 1000`,
      )
      .bind(org.id),
    db
      .prepare(
        "SELECT person_id, milestone FROM shura_checkins WHERE org_id = ? AND milestone != 'periodic'",
      )
      .bind(org.id),
  ]);
  const people = (rowsRes?.results ?? []) as {
    id: string;
    full_name: string;
    title: string;
    department: string;
    status: string;
    start_date: string;
    manager_user_id: string | null;
  }[];
  const recorded = new Map<string, Set<string>>();
  for (const r of (checkinsRes?.results ?? []) as { person_id: string; milestone: string }[]) {
    const set = recorded.get(r.person_id) ?? new Set<string>();
    set.add(r.milestone);
    recorded.set(r.person_id, set);
  }
  const steward = can.has('hr:people.write');
  const d = today(ctx);
  const due = people
    .filter((p) => p.status !== 'terminated' && (steward || p.manager_user_id === userId))
    .flatMap((p) =>
      dueCheckins(p.start_date, d, recorded.get(p.id) ?? new Set()).map((x) => ({ p, x })),
    )
    .sort((a, b) => (a.x.due < b.x.due ? -1 : 1));
  const href = (id: string) => sectionHref('people', lang, `&person=${encodeURIComponent(id)}`);
  const duePanel = due.length
    ? panel(
        ctx.ops.dueCheckins,
        rows(
          due.map(({ p, x }) => ({
            icon: 'İş',
            tone: x.late ? ('late' as const) : ('wait' as const),
            title: `${p.full_name} · ${lbl(ctx, x.milestone)}`,
            href: href(p.id),
            note: x.late ? ws.lateSince(dateText(lang, x.due)) : ws.dueBy(dateText(lang, x.due)),
          })),
          '',
        ),
        { flush: true, count: due.length },
      )
    : '';
  const groups = new Map<string, typeof people>();
  for (const p of people) {
    const k = p.department || ws.noDepartment;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const directory = [...groups.entries()]
    .map(
      ([dept, list]) =>
        `<li class="dept" style="background:var(--surface-2);min-height:auto;padding:0.4rem 1.1rem;font-size:0.8rem;font-weight:600;color:var(--muted)">${escHtml(dept)} · ${list.length}</li>${list
          .map(
            (p) =>
              `<li data-search="${escHtml(`${p.full_name} ${p.title} ${p.department}`.toLocaleLowerCase(lang === 'en' ? 'en' : 'tr'))}"><span class="ico" aria-hidden="true">${escHtml(p.full_name.slice(0, 1))}</span><div class="what"><a href="${href(p.id)}">${escHtml(p.full_name)}</a><small>${escHtml(p.title || '—')}</small></div><span class="end">${status(lbl(ctx, p.status), p.status === 'active' ? 'good' : p.status === 'onboarding' ? 'info' : undefined)}</span></li>`,
          )
          .join('')}`,
    )
    .join('');
  const search = `<input class="search" type="search" data-filter="people" placeholder="${escHtml(ws.search)}" aria-label="${escHtml(ws.search)}" />`;
  return `${pageHead(ws.nav.people, ws.peopleLede)}${duePanel}${addPersonForm}${panel(ws.nav.people, people.length ? `<ul class="rows" data-filtered="people">${directory}</ul>` : `<div class="panel-body"><p class="muted">${escHtml(text.empty.people)}</p></div>`, { flush: true, count: people.length, tools: search })}`;
}
