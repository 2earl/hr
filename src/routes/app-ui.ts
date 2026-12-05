import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { systemClock } from '../adapters/system';
import { holds, isOrgMember, organizationsOf } from '../authz';
import { escHtml, renderPage } from '../brand';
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
import {
  canTransitionCandidateStage,
  EMPLOYMENT_TYPES,
  REMOTE_POLICIES,
} from '../domain/recruiting';
import {
  CANDIDATE_MESSAGE_KINDS,
  isSlaOverdue,
  redactCandidateForBlindReview,
} from '../domain/stewardship';
import {
  canAcknowledgeCovenant,
  canReadLedger,
  canReadNaseehah,
  canRecordAbout,
  dueCheckins,
  ledgerCapacities,
} from '../domain/trust-ledger';
import { isValidMonth } from '../domain/payroll';
import type { CandidateStage } from '../domain/types';
import type { AppEnv } from '../http';
import {
  type ConsoleText,
  consoleText,
  type Dictionary,
  type Lang,
  type PeopleOpsText,
  peopleOpsText,
  t,
} from '../i18n';
import { loadPayrollSummary } from './org';
import { loginSignOutUrl, resolveLang } from '../lang';
import { clientId } from '../auth/oidc';

/**
 * The signed-in console (WP-15). Every tab is shown only when login allows it (fail closed: if
 * login can't be asked, nothing is shown). "My record" is the person's own ledger, reached by
 * ownership like `/v1/orgs/:orgId/me`; its forms post to those endpoints through
 * `/assets/forms.js` with the session’s CSRF token.
 */
export const appUiRoutes = new Hono<AppEnv>();

interface SessionRow {
  id: string;
  user_id: string;
  org_id: string | null;
  aal2_at: number | null;
  csrf_token: string;
  expires_at: number;
}

type Tab = 'me' | 'jobs' | 'people' | 'leave' | 'payroll' | 'audit';

const CONSOLE_PERMISSIONS: readonly HrPermission[] = [
  'hr:jobs.read',
  'hr:jobs.write',
  'hr:candidates.read',
  'hr:candidates.write',
  'hr:people.read',
  'hr:people.write',
  'hr:leave.read',
  'hr:leave.write',
  'hr:leave.approve',
  'hr:audit.read',
  'hr:org.admin',
];

const STAFF_TABS: readonly { tab: Exclude<Tab, 'me'>; permission: HrPermission }[] = [
  { tab: 'jobs', permission: 'hr:jobs.read' },
  { tab: 'people', permission: 'hr:people.read' },
  { tab: 'leave', permission: 'hr:leave.read' },
  { tab: 'payroll', permission: 'hr:org.admin' },
  { tab: 'audit', permission: 'hr:audit.read' },
];

const day = (unixSeconds: number | null | undefined) =>
  unixSeconds ? new Date(unixSeconds * 1000).toISOString().slice(0, 10) : '';

const label = (text: ConsoleText, code: string) => escHtml(text.labels[code] ?? code);

function page(lang: Lang, title: string, body: string, csrf?: string): string {
  return renderPage(lang, title, body, csrf ? { csrf } : {});
}

function notice(lang: Lang, title: string, message: string): string {
  return page(lang, title, `<section class="card"><p>${escHtml(message)}</p></section>`);
}

/** Which organization to open: one form per organization, posting to `/app/org`. */
function chooser(
  lang: Lang,
  title: string,
  text: ConsoleText,
  orgs: { orgId: string; name: string }[],
  csrf: string,
): string {
  const rows = orgs
    .map(
      (o) =>
        `<form method="post" action="/app/org" class="card" style="display:flex;justify-content:space-between;align-items:center;gap:1rem">` +
        `<strong>${escHtml(o.name)}</strong>` +
        `<input type="hidden" name="org" value="${escHtml(o.orgId)}" />` +
        `<input type="hidden" name="csrf" value="${escHtml(csrf)}" />` +
        `<button class="btn" type="submit">${escHtml(text.open)}</button></form>`,
    )
    .join('');
  return page(lang, title, `<h1>${escHtml(text.chooseOrg)}</h1>${rows}`);
}

async function consoleSession(
  c: { env: Env; req: { header(name: string): string | undefined } },
  sessionId: string | undefined,
) {
  if (!sessionId) return null;
  return c.env.DB.prepare(
    'SELECT id, user_id, org_id, aal2_at, csrf_token, expires_at FROM console_sessions WHERE id = ? AND expires_at > ?',
  )
    .bind(sessionId, systemClock.now())
    .first<SessionRow>();
}

// The chooser again, to switch to another organization.
appUiRoutes.get('/app/org', async (c) => {
  const session = await consoleSession(c, getCookie(c, 'hr_session', 'host'));
  if (!session) return c.redirect('/auth/login?next=/app', 302);
  const lang = await resolveLang(c, session.user_id);
  const dict = t(lang);
  const text = consoleText(lang);
  c.header('cache-control', 'no-store');
  let orgs: { orgId: string; name: string }[];
  try {
    orgs = await organizationsOf(c.env, session.user_id);
  } catch {
    return c.html(notice(lang, dict.brandName, text.authUnavailable), 503);
  }
  if (orgs.length === 0) return c.redirect('/app', 303);
  return c.html(chooser(lang, dict.brandName, text, orgs, session.csrf_token));
});

// Opens the chosen organization: the session's CSRF token, and membership checked with login.
appUiRoutes.post('/app/org', async (c) => {
  const session = await consoleSession(c, getCookie(c, 'hr_session', 'host'));
  if (!session) return c.redirect('/auth/login?next=/app', 302);
  const form = await c.req.formData();
  const org = form.get('org');
  const csrf = form.get('csrf');
  if (typeof csrf !== 'string' || csrf !== session.csrf_token) return c.text('forbidden', 403);
  if (typeof org !== 'string' || !/^org_[A-Za-z0-9_-]{1,60}$/.test(org)) {
    return c.text('bad request', 400);
  }
  const lang = await resolveLang(c, session.user_id);
  const text = consoleText(lang);
  let member: boolean;
  try {
    member = await isOrgMember(c.env, org, session.user_id);
  } catch {
    return c.html(notice(lang, t(lang).brandName, text.authUnavailable), 503);
  }
  if (!member) return c.html(notice(lang, t(lang).brandName, text.notMember), 403);
  await c.env.DB.prepare('UPDATE console_sessions SET org_id = ? WHERE id = ?')
    .bind(org, session.id)
    .run();
  return c.redirect('/app', 303);
});

appUiRoutes.get('/app', async (c) => {
  const sessionId = getCookie(c, 'hr_session', 'host');
  if (!sessionId) return c.redirect('/auth/login?next=/app', 302);

  const now = systemClock.now();
  const session = await c.env.DB.prepare(
    'SELECT id, user_id, org_id, aal2_at, csrf_token, expires_at FROM console_sessions WHERE id = ? AND expires_at > ?',
  )
    .bind(sessionId, now)
    .first<SessionRow>();
  if (!session) return c.redirect('/auth/login?next=/app', 302);

  const queryLang = c.req.query('lang');
  const lang = await resolveLang(c, session.user_id);
  const dict = t(lang);
  const text = consoleText(lang);
  const ops = peopleOpsText(lang);
  let orgId = session.org_id;
  c.header('cache-control', 'no-store');

  // A sign-in that named no organization (the button on the home page): the one the person is
  // in is opened; with several they choose; with none they're told where to make one.
  if (!orgId) {
    let orgs: { orgId: string; name: string }[];
    try {
      orgs = await organizationsOf(c.env, session.user_id);
    } catch {
      return c.html(notice(lang, dict.brandName, text.authUnavailable), 503);
    }
    if (orgs.length === 0) {
      return c.html(
        page(
          lang,
          dict.brandName,
          `<section class="card"><p>${escHtml(text.noOrgYet)}</p><p><a href="${escHtml(`${c.env.LOGIN_ORIGIN}/account/orgs`)}">${escHtml(text.createOrg)}</a></p></section>`,
        ),
      );
    }
    if (orgs.length > 1)
      return c.html(chooser(lang, dict.brandName, text, orgs, session.csrf_token));
    orgId = orgs[0]?.orgId ?? null;
    if (!orgId) return c.html(notice(lang, dict.brandName, text.noOrg));
    await c.env.DB.prepare('UPDATE console_sessions SET org_id = ? WHERE id = ?')
      .bind(orgId, session.id)
      .run();
  }

  const auth = {
    subject: { type: 'user' as const, id: session.user_id },
    scopes: ['hr:console'],
    aal2At: session.aal2_at,
    ip: c.req.header('cf-connecting-ip') ?? null,
  };

  // What this person may see and do, decided by login. Fail closed. The API routes the forms post
  // to check again; these only decide what is shown.
  let member: boolean;
  let can: Set<HrPermission>;
  try {
    const [isMember, ...grants] = await Promise.all([
      isOrgMember(c.env, orgId, session.user_id),
      ...CONSOLE_PERMISSIONS.map((p) => holds(c.env, auth, orgId, p)),
    ]);
    member = isMember;
    can = new Set(CONSOLE_PERMISSIONS.filter((_, i) => grants[i]));
  } catch {
    return c.html(notice(lang, dict.brandName, text.authUnavailable), 503);
  }
  if (!member) return c.html(notice(lang, dict.brandName, text.notMember), 403);
  const allowed = new Set<Tab>(['me']);
  for (const s of STAFF_TABS) if (can.has(s.permission)) allowed.add(s.tab);

  const org = await c.env.DB.prepare('SELECT id, name, slug, status FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ id: string; name: string; slug: string; status: string }>();

  if (!org) {
    return c.html(page(lang, text.setupTitle, renderSetup(orgId, text), session.csrf_token));
  }

  const requested = c.req.query('tab') as Tab | undefined;
  const tab: Tab = requested ?? 'me';
  const langParam = queryLang ? `&lang=${lang}` : '';

  let contentHtml: string;
  let status: 200 | 403 = 200;
  if (!allowed.has(tab)) {
    status = 403;
    contentHtml = `<section class="card"><p>${escHtml(text.forbiddenTab)}</p></section>`;
  } else if (tab === 'me') {
    contentHtml = await renderMyRecord(c.env.DB, orgId, session.user_id, text, can);
  } else if (tab === 'jobs' && c.req.query('job')) {
    contentHtml = can.has('hr:candidates.read')
      ? await renderCandidates(c.env.DB, org, c.req.query('job') ?? '', text, lang, can, now)
      : `<section class="card"><p>${escHtml(text.forbiddenTab)}</p></section>`;
    if (!can.has('hr:candidates.read')) status = 403;
  } else if (tab === 'people' && c.req.query('person')) {
    contentHtml = await renderPerson(
      c.env.DB,
      org,
      c.req.query('person') ?? '',
      text,
      ops,
      dict,
      lang,
      can,
      session.user_id,
    );
  } else if (tab === 'payroll') {
    contentHtml = await renderPayroll(c.env.DB, org, c.req.query('month'), ops, dict, lang);
  } else {
    contentHtml = await renderStaffTab(c.env.DB, org, tab, text, dict, lang, can, session.user_id);
  }

  const order: Tab[] = ['me', 'jobs', 'people', 'leave', 'payroll', 'audit'];
  const nav = order
    .filter((k) => allowed.has(k))
    .map(
      (k) =>
        `<a class="badge" style="margin-right:0.5rem;text-decoration:none;${tab === k ? 'border-color:var(--action);font-weight:600' : ''}" href="/app?tab=${k}${langParam}"${tab === k ? ' aria-current="page"' : ''}>${escHtml(k === 'payroll' ? ops.payrollTab : text.tabs[k])}</a>`,
    )
    .join('');

  return c.html(
    page(
      lang,
      org.name,
      `<nav class="topbar">
        <a class="brandmark" href="/">${escHtml(dict.brandName)}</a>
        <span><a href="/app?tab=${tab}&lang=${lang === 'en' ? 'tr' : 'en'}">${lang === 'en' ? 'Türkçe' : 'English'}</a> ·
        <form data-api="/auth/logout" data-redirect="${escHtml(loginSignOutUrl(c.env.LOGIN_ORIGIN, clientId(c.env.ORIGIN), `${c.env.ORIGIN}/`))}" data-error="${escHtml(text.saveFailed)}" style="display:inline"><button class="linklike" type="submit">${escHtml(dict.signOut)}</button><span role="status"></span></form></span>
      </nav>
      <header style="margin:1.5rem 0">
        <h1>${escHtml(org.name)}</h1>
        <p class="muted">${escHtml(dict.brandName)} · <a href="/careers/${escHtml(org.slug)}">/careers/${escHtml(org.slug)}</a> · <a href="/app/org">${escHtml(text.changeOrg)}</a></p>
        <nav style="margin-top:1rem" aria-label="${escHtml(dict.brandName)}">${nav}</nav>
      </header>
      ${contentHtml}`,
      session.csrf_token,
    ),
    status,
  );
});

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  status: string;
}

interface FormSpec {
  api: string;
  submit: string;
  error: string;
  inner?: string;
  method?: 'POST' | 'PATCH';
  extra?: Record<string, string | boolean>;
  bool?: string;
  number?: string;
  quiet?: boolean;
  /** Asked before sending (for acts that close something). */
  confirm?: string;
}

/** A `<form data-api>` handled by `/assets/forms.js`; the API it posts to decides again. */
function apiForm(f: FormSpec): string {
  const attrs = [
    `data-api="${escHtml(f.api)}"`,
    `data-error="${escHtml(f.error)}"`,
    f.method && f.method !== 'POST' ? `data-method="${f.method}"` : '',
    f.extra ? `data-extra="${escHtml(JSON.stringify(f.extra))}"` : '',
    f.bool ? `data-bool="${f.bool}"` : '',
    f.number ? `data-number="${f.number}"` : '',
    f.confirm ? `data-confirm="${escHtml(f.confirm)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<form ${attrs}>${f.inner ?? ''}<button class="${f.quiet ? 'btn-quiet' : 'btn'}" type="submit">${escHtml(f.submit)}</button><p role="status" aria-live="polite"></p></form>`;
}

const input = (
  name: string,
  labelText: string,
  type = 'text',
  extra = 'required',
  hint = '',
): string =>
  `<label class="field"><span>${escHtml(labelText)}</span><input type="${type}" name="${name}" ${extra} />${hint ? `<small class="muted">${escHtml(hint)}</small>` : ''}</label>`;

const select = (name: string, labelText: string, options: [string, string][]): string =>
  `<label class="field"><span>${escHtml(labelText)}</span><select name="${name}" required>${options
    .map(([v, l]) => `<option value="${escHtml(v)}">${escHtml(l)}</option>`)
    .join('')}</select></label>`;

function renderSetup(orgId: string, text: ConsoleText): string {
  return `<section class="card">
    <h1 style="margin-top:0">${escHtml(text.setupTitle)}</h1>
    <p>${escHtml(text.setupBody)}</p>
    ${apiForm({
      api: '/v1/orgs',
      extra: { id: orgId },
      submit: text.setupSubmit,
      error: text.setupFailed,
      inner: `${input('name', text.setupName, 'text', 'required minlength="2" maxlength="120"')}
        ${input('slug', text.setupSlug, 'text', 'required pattern="[a-z0-9-]{2,64}" maxlength="64"', text.setupSlugHint)}`,
    })}
  </section>`;
}

const STAGES: readonly CandidateStage[] = ['applied', 'meet_first', 'interview', 'offer', 'hired'];

async function renderStaffTab(
  db: D1Database,
  org: OrgRow,
  tab: Exclude<Tab, 'me' | 'payroll'>,
  text: ConsoleText,
  dict: Dictionary,
  lang: Lang,
  can: ReadonlySet<HrPermission>,
  userId: string,
): Promise<string> {
  const orgId = org.id;
  const api = `/v1/orgs/${encodeURIComponent(orgId)}`;
  const empty = `<p class="muted">${escHtml(text.empty[tab])}</p>`;
  const words = dict as unknown as Record<string, string>;
  const langParam = lang === 'en' ? '&lang=en' : '';

  if (tab === 'people') {
    const ops = peopleOpsText(lang);
    const [rowsRes, checkinsRes] = await db.batch([
      db
        .prepare(
          `SELECT p.id, p.full_name, p.title, p.department, p.status, p.start_date, m.user_id AS manager_user_id
           FROM people p LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
           WHERE p.org_id = ? ORDER BY p.full_name ASC LIMIT 500`,
        )
        .bind(orgId),
      db
        .prepare(
          "SELECT person_id, milestone FROM shura_checkins WHERE org_id = ? AND milestone != 'periodic'",
        )
        .bind(orgId),
    ]);
    const rows = (rowsRes?.results ?? []) as {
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
    const today = new Date(systemClock.now() * 1000).toISOString().slice(0, 10);
    // Check-ins owed: to stewards for everyone, to a manager for their own reports.
    const due = rows
      .filter((p) => p.status !== 'terminated' && (steward || p.manager_user_id === userId))
      .flatMap((p) =>
        dueCheckins(p.start_date, today, recorded.get(p.id) ?? new Set()).map((d) => ({ p, d })),
      )
      .sort((a, b) => (a.d.due < b.d.due ? -1 : 1));
    const dueHtml = due.length
      ? `<section class="card"><h3>${escHtml(ops.dueCheckins)}</h3>${due
          .map(
            ({ p, d }) =>
              `<p><a href="/app?tab=people&person=${encodeURIComponent(p.id)}${langParam}">${escHtml(p.full_name)}</a> · ${label(text, d.milestone)} ${escHtml(ops.dueOn(d.due))}${d.late ? ` <span class="sla-late">${escHtml(ops.late)}</span>` : ''}</p>`,
          )
          .join('')}</section>`
      : '';
    const form = steward
      ? `<details class="card"><summary>${escHtml(text.addPerson)}</summary>${apiForm({
          api: `${api}/people`,
          submit: text.save,
          error: text.saveFailed,
          inner: `<div class="row">${input('full_name', text.fullName, 'text', 'required minlength="2" maxlength="120"')}${input('email', text.email, 'email', 'required maxlength="180"')}</div>
            <div class="row">${input('title', text.title, 'text', 'maxlength="120"')}${input('department', text.department, 'text', 'maxlength="80"')}</div>
            <div class="row">${select(
              'employment_type',
              text.employmentType,
              (['full_time', 'part_time', 'contractor', 'intern'] as const).map((k) => [
                k,
                words[k === 'contractor' ? 'contract' : k] ?? k,
              ]),
            )}${input('start_date', text.startDate, 'date')}</div>
            ${input('user_id', text.loginUserId, 'text', 'maxlength="80"', text.loginUserIdHint)}`,
        })}</details>`
      : '';
    const list = rows.length
      ? rows
          .map(
            (p) =>
              `<div class="card"><a href="/app?tab=people&person=${encodeURIComponent(p.id)}${langParam}"><strong>${escHtml(p.full_name)}</strong></a> · <span class="muted">${escHtml(p.title)}${p.department ? ` (${escHtml(p.department)})` : ''}</span> <span class="badge">${label(text, p.status)}</span></div>`,
          )
          .join('')
      : empty;
    return dueHtml + form + list;
  }

  if (tab === 'leave') {
    const [rows, holidays, policyList] = await db.batch([
      db
        .prepare(
          `SELECT lr.id, lr.start_date, lr.end_date, lr.days, lr.status, lr.reason, p.full_name, p.user_id
           FROM leave_requests lr JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
           WHERE lr.org_id = ? ORDER BY (lr.status = 'pending') DESC, lr.created_at DESC LIMIT 100`,
        )
        .bind(orgId),
      db.prepare('SELECT COUNT(*) AS n FROM org_holidays WHERE org_id = ?').bind(orgId),
      db
        .prepare(
          'SELECT name, leave_type, annual_days FROM leave_policies WHERE org_id = ? ORDER BY name ASC',
        )
        .bind(orgId),
    ]);
    const policyRows = (policyList?.results ?? []) as {
      name: string;
      leave_type: string;
      annual_days: number;
    }[];
    const requests = (rows?.results ?? []) as {
      id: string;
      start_date: string;
      end_date: string;
      days: number;
      status: string;
      reason: string;
      full_name: string;
      user_id: string | null;
    }[];
    const holidayCount = ((holidays?.results ?? [])[0] as { n: number } | undefined)?.n ?? 0;
    const approver = can.has('hr:leave.approve');
    const calendar = `<section class="card"><h3>${escHtml(text.holidaysTitle)}</h3><p class="muted">${escHtml(text.holidaysCount(holidayCount))}</p>${
      approver && holidayCount === 0
        ? apiForm({
            api: `${api}/leave/holidays/seed-tr`,
            submit: text.seedHolidays,
            error: text.saveFailed,
            quiet: true,
          })
        : ''
    }</section>`;
    const list = requests.length
      ? requests
          .map((r) => {
            const own = r.user_id === userId;
            const decide =
              r.status === 'pending' && approver
                ? own
                  ? `<p class="muted">${escHtml(text.ownLeaveNote)}</p>`
                  : `<div class="inline-forms">${apiForm({
                      api: `${api}/leave/requests/${encodeURIComponent(r.id)}/decision`,
                      extra: { decision: 'approved' },
                      submit: text.approve,
                      error: text.saveFailed,
                    })}${apiForm({
                      api: `${api}/leave/requests/${encodeURIComponent(r.id)}/decision`,
                      extra: { decision: 'rejected' },
                      submit: text.reject,
                      error: text.saveFailed,
                      quiet: true,
                    })}</div>`
                : '';
            return `<div class="card"><strong>${escHtml(r.full_name)}</strong> · ${escHtml(r.start_date)} → ${escHtml(r.end_date)} (${r.days}) <span class="badge">${label(text, r.status)}</span>${r.reason ? `<p class="muted">${escHtml(r.reason)}</p>` : ''}${decide}</div>`;
          })
          .join('')
      : empty;
    const policiesHtml = `<section class="card"><h3>${escHtml(text.policies)}</h3>${
      policyRows.length
        ? policyRows
            .map(
              (p) =>
                `<p>${escHtml(p.name)} <span class="badge">${label(text, p.leave_type)}</span> <span class="muted">${p.annual_days}</span></p>`,
            )
            .join('')
        : `<p class="muted">${escHtml(text.noPolicies)}</p>`
    }${
      approver
        ? `<details><summary>${escHtml(text.addPolicy)}</summary>${apiForm({
            api: `${api}/leave/policies`,
            submit: text.save,
            error: text.saveFailed,
            number: 'annual_days',
            inner: `<div class="row">${input('name', text.policyName, 'text', 'required minlength="2" maxlength="80"')}${select(
              'leave_type',
              text.leaveType,
              (['annual', 'sick', 'parental', 'unpaid', 'other'] as const).map((k) => [
                k,
                text.labels[k] ?? k,
              ]),
            )}${input('annual_days', text.annualDays, 'number', 'required min="0" max="365" step="0.5"')}</div>`,
          })}</details>`
        : ''
    }</section>`;
    return calendar + policiesHtml + list;
  }

  if (tab === 'audit') {
    const rows = await db
      .prepare(
        'SELECT seq, action, target_type, target_id, at FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 100',
      )
      .bind(orgId)
      .all<{ seq: number; action: string; target_type: string; target_id: string; at: number }>();
    return rows.results.length
      ? rows.results
          .map(
            (l) =>
              `<div class="card">#${l.seq} <strong>${escHtml(l.action)}</strong> · <span class="muted">${escHtml(l.target_type)}:${escHtml(l.target_id)} · ${day(l.at)}</span></div>`,
          )
          .join('')
      : empty;
  }

  // Jobs
  const rows = await db
    .prepare(
      `SELECT j.id, j.slug, j.title, j.department, j.location, j.status,
              (SELECT COUNT(*) FROM candidates c WHERE c.org_id = j.org_id AND c.job_id = j.id AND c.stage NOT IN ('hired', 'archived')) AS open_candidates
       FROM jobs j WHERE j.org_id = ? ORDER BY j.created_at DESC LIMIT 100`,
    )
    .bind(orgId)
    .all<{
      id: string;
      slug: string;
      title: string;
      department: string;
      location: string;
      status: string;
      open_candidates: number;
    }>();
  const writer = can.has('hr:jobs.write');
  const prompts: [string, string][] = [
    ['', text.ownPrompt],
    ...ASYMMETRIC_PROMPTS.map((p): [string, string] => {
      const q = lang === 'en' ? p.prompt_en : p.prompt_tr;
      return [q, q];
    }),
  ];
  const form = writer
    ? `<details class="card"><summary>${escHtml(text.newJob)}</summary>${apiForm({
        api: `${api}/jobs`,
        submit: text.createJob,
        error: text.saveFailed,
        inner: `${input('title', text.jobTitle, 'text', 'required minlength="2" maxlength="140"')}
          <div class="row">${input('department', text.department, 'text', 'required minlength="2" maxlength="80"')}${input('location', text.location, 'text', 'required minlength="2" maxlength="120"')}</div>
          <div class="row">${select(
            'employment_type',
            text.employmentType,
            EMPLOYMENT_TYPES.map((k) => [k, words[k] ?? k]),
          )}${select(
            'remote_policy',
            text.remotePolicy,
            REMOTE_POLICIES.map((k) => [k, words[k] ?? k]),
          )}</div>
          <label class="field"><span>${escHtml(text.description)}</span><textarea name="description" required minlength="10" maxlength="20000" rows="6"></textarea></label>
          <label class="field"><span>${escHtml(text.requirements)}</span><textarea name="requirements" maxlength="10000" rows="4"></textarea></label>
          ${select('values_prompt', text.meetFirstPrompt, prompts).replace(' required', '')}`,
      })}</details>`
    : '';
  const list = rows.results.length
    ? rows.results
        .map((j) => {
          const next =
            j.status === 'published'
              ? { status: 'closed', label: text.close }
              : j.status === 'closed'
                ? { status: 'published', label: text.reopen }
                : j.status === 'draft'
                  ? { status: 'published', label: text.publish }
                  : null;
          const actions = [
            can.has('hr:candidates.read')
              ? `<a class="btn-quiet" href="/app?tab=jobs&job=${encodeURIComponent(j.id)}${langParam}">${escHtml(text.candidates)} (${j.open_candidates})</a>`
              : '',
            j.status === 'published'
              ? `<a href="/careers/${escHtml(org.slug)}#${escHtml(j.slug)}">${escHtml(text.careersPage)}</a>`
              : '',
            writer && next
              ? apiForm({
                  api: `${api}/jobs/${encodeURIComponent(j.id)}`,
                  method: 'PATCH',
                  extra: { status: next.status },
                  submit: next.label,
                  error: text.saveFailed,
                  quiet: next.status === 'closed',
                })
              : '',
          ]
            .filter(Boolean)
            .join('');
          return `<div class="card"><strong>${escHtml(j.title)}</strong> · <span class="muted">${escHtml(j.department)} · ${escHtml(j.location)}</span> <span class="badge">${label(text, j.status)}</span>${actions ? `<div class="inline-forms">${actions}</div>` : ''}</div>`;
        })
        .join('')
    : empty;
  return form + list;
}

interface CandidateViewRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  meet_first_note: string;
  stage: CandidateStage;
  sla_due_at: number | null;
  last_responded_at: number | null;
  created_at: number;
}

/** One opening's candidates: stage, overdue answers, stage moves and courteous replies. */
async function renderCandidates(
  db: D1Database,
  org: OrgRow,
  jobId: string,
  text: ConsoleText,
  lang: Lang,
  can: ReadonlySet<HrPermission>,
  now: number,
): Promise<string> {
  const back = `<p><a href="/app?tab=jobs${lang === 'en' ? '&lang=en' : ''}">${escHtml(text.backToJobs)}</a></p>`;
  const job = await db
    .prepare('SELECT id, title, blind_review FROM jobs WHERE id = ? AND org_id = ?')
    .bind(jobId, org.id)
    .first<{ id: string; title: string; blind_review: number }>();
  if (!job) return `${back}<p class="muted">${escHtml(text.empty.jobs)}</p>`;
  const rows = await db
    .prepare(
      `SELECT id, full_name, email, phone, linkedin_url, portfolio_url, meet_first_note, stage,
              sla_due_at, last_responded_at, created_at
       FROM candidates WHERE org_id = ? AND job_id = ? ORDER BY created_at DESC LIMIT 200`,
    )
    .bind(org.id, job.id)
    .all<CandidateViewRow>();
  const api = `/v1/orgs/${encodeURIComponent(org.id)}/candidates`;
  const writer = can.has('hr:candidates.write');
  const words = text.messageKinds;
  const candidates = rows.results
    .map((cand) => ({
      cand: redactCandidateForBlindReview(cand, job.blind_review === 1),
      overdue: isSlaOverdue(cand.sla_due_at, cand.last_responded_at, cand.stage, now),
    }))
    // Overdue first: they have waited longest for an answer.
    .sort((a, b) => Number(b.overdue) - Number(a.overdue));

  // Reviews and touchpoints, shown only to those who may read candidates (human shura only).
  const ops = peopleOpsText(lang);
  const fbRows = await db
    .prepare(
      `SELECT f.candidate_id, f.stage, f.score, f.recommendation, f.notes, f.credit_posture,
              f.blame_posture, f.correction_response, f.ghiba_restraint, f.created_at
       FROM candidate_feedback f JOIN candidates c ON c.id = f.candidate_id AND c.org_id = f.org_id
       WHERE f.org_id = ? AND c.job_id = ? ORDER BY f.created_at DESC`,
    )
    .bind(org.id, job.id)
    .all<{
      candidate_id: string;
      stage: string;
      score: number;
      recommendation: string;
      notes: string;
      credit_posture: string | null;
      blame_posture: string | null;
      correction_response: string | null;
      ghiba_restraint: string | null;
      created_at: number;
    }>();
  const byCandidate = new Map<string, typeof fbRows.results>();
  for (const f of fbRows.results) {
    const list = byCandidate.get(f.candidate_id) ?? [];
    list.push(f);
    byCandidate.set(f.candidate_id, list);
  }
  const markerKeys = [
    ['credit_posture', CREDIT_POSTURES],
    ['blame_posture', BLAME_POSTURES],
    ['correction_response', CORRECTION_RESPONSES],
    ['ghiba_restraint', GHIBA_RESTRAINTS],
  ] as const;
  const opt = (k: string) => escHtml(ops.options[k] ?? k);
  const reviewBlock = (candidateId: string, stage: string): string => {
    const reviews = byCandidate.get(candidateId) ?? [];
    const listHtml = reviews
      .map(
        (
          f,
        ) => `<div class="notice" style="margin-bottom:0.5rem"><strong>${opt(`recommendation.${f.recommendation}`)}</strong> · ${f.score}/5 · <span class="muted">${escHtml(words[f.stage] ?? f.stage)} · ${day(f.created_at)}</span>
          ${f.notes ? `<p style="white-space:pre-line;margin:0.4rem 0 0">${escHtml(f.notes)}</p>` : ''}
          <p class="muted" style="margin:0.4rem 0 0">${markerKeys
            .flatMap(([k]) => {
              const v = f[k];
              return v ? [opt(`${k}.${v}`)] : [];
            })
            .join(' · ')}</p></div>`,
      )
      .join('');
    const forms = writer
      ? `${apiForm({
          api: `${api}/${encodeURIComponent(candidateId)}/feedback`,
          submit: ops.writeReview,
          error: text.saveFailed,
          number: 'score',
          extra: { stage },
          inner: `<div class="row">${select(
            'recommendation',
            ops.recommendation,
            (['strong_yes', 'yes', 'neutral', 'no', 'strong_no'] as const).map(
              (k): [string, string] => [k, ops.options[`recommendation.${k}`] ?? k],
            ),
          )}${input('score', ops.score, 'number', 'required min="1" max="5" step="1"')}</div>
            <label class="field"><span>${escHtml(ops.notes)}</span><textarea name="notes" maxlength="5000" rows="3"></textarea></label>
            <p class="muted">${escHtml(ops.observationsHint)}</p>
            <div class="row">${markerKeys
              .map(([k, values]) =>
                selectWith(
                  k,
                  ops.markers[k],
                  [
                    ['', '—'],
                    ...values.map((v): [string, string] => [v, ops.options[`${k}.${v}`] ?? v]),
                  ],
                  '',
                ),
              )
              .join('')}</div>`,
        })}
        <details><summary>${escHtml(ops.addTouchpoint)}</summary>${apiForm({
          api: `${api}/${encodeURIComponent(candidateId)}/touchpoints`,
          submit: text.save,
          error: text.saveFailed,
          bool: 'promise_kept',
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
            <label class="field"><span>${escHtml(ops.notes)}</span><textarea name="note" maxlength="2000" rows="2"></textarea></label>`,
        })}</details>`
      : '';
    if (!listHtml && !forms) return '';
    return `<details><summary>${escHtml(ops.feedback)} (${reviews.length})</summary>${listHtml}${forms}</details>`;
  };

  const list = candidates.length
    ? candidates
        .map(({ cand, overdue }) => {
          const moves = writer
            ? STAGES.filter(
                (st) => st !== cand.stage && canTransitionCandidateStage(cand.stage, st),
              )
                .map((st) =>
                  apiForm({
                    api: `${api}/${encodeURIComponent(cand.id)}/stage`,
                    extra: { stage: st },
                    submit: words[st] ?? st,
                    error: text.saveFailed,
                    quiet: true,
                  }),
                )
                .join('')
            : '';
          const replies =
            writer && cand.stage !== 'archived' && cand.stage !== 'hired'
              ? CANDIDATE_MESSAGE_KINDS.map((k) =>
                  apiForm({
                    api: `${api}/${encodeURIComponent(cand.id)}/respond`,
                    extra: { kind: k, lang },
                    submit: words[k] ?? k,
                    error: text.saveFailed,
                    quiet: true,
                    ...(k === 'dignified_closure' ? { confirm: ops.confirmClosure } : {}),
                  }),
                ).join('')
              : '';
          const links = [cand.linkedin_url, cand.portfolio_url]
            .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)))
            .map(
              (u) => `<a href="${escHtml(u)}" rel="noopener noreferrer nofollow">${escHtml(u)}</a>`,
            )
            .join(' · ');
          return `<article class="card">
            <p><strong>${escHtml(cand.full_name)}</strong> <span class="badge">${escHtml(words[cand.stage] ?? label(text, cand.stage))}</span>
              ${overdue ? `<span class="sla-late">${escHtml(text.overdue)}</span>` : ''}
              <span class="muted">${day(cand.created_at)}</span></p>
            <p class="muted">${escHtml(cand.email)}${cand.phone ? ` · ${escHtml(cand.phone)}` : ''}${links ? ` · ${links}` : ''}</p>
            ${cand.meet_first_note ? `<p style="white-space:pre-line">${escHtml(cand.meet_first_note)}</p>` : ''}
            ${moves ? `<div class="inline-forms"><span class="muted">${escHtml(text.moveTo)}</span>${moves}</div>` : ''}
            ${replies ? `<div class="inline-forms"><span class="muted">${escHtml(text.reply)}</span>${replies}</div>` : ''}
            ${reviewBlock(cand.id, cand.stage)}
          </article>`;
        })
        .join('')
    : `<p class="muted">${escHtml(text.noCandidates)}</p>`;
  return `${back}<h2>${escHtml(job.title)} — ${escHtml(text.candidates)}</h2>${list}`;
}

interface CovenantRow {
  id: string;
  role_stewardship: string;
  working_norms: string;
  org_commitments: string;
  manager_acknowledged_at: number | null;
  person_acknowledged_at: number | null;
  created_at: number;
}

interface CheckinRow {
  id: string;
  milestone: string;
  org_kept_promises: number;
  person_org_kept_promises: number | null;
  person_note: string;
  person_responded_at: number | null;
  created_at: number;
}

interface ReviewRow {
  id: string;
  period: string;
  quwwah_growth: string;
  amanah_stewardship: string;
  support_needed: string;
  person_reflection: string;
  acknowledged_at: number | null;
}

interface BalanceRow {
  year: number;
  entitled_days: number;
  used_days: number;
  name: string;
}

const field = (title: string, value: string) =>
  value ? `<p><strong>${escHtml(title)}</strong><br />${escHtml(value)}</p>` : '';

function postForm(
  api: string,
  text: ConsoleText,
  inner: string,
  submit: string,
  boolField?: string,
): string {
  return `<form data-api="${escHtml(api)}" data-error="${escHtml(text.saveFailed)}"${boolField ? ` data-bool="${boolField}"` : ''}>
    ${inner}
    <button class="btn" type="submit">${escHtml(submit)}</button>
    <p class="muted" role="status" aria-live="polite"></p>
  </form>`;
}

const textarea = (name: string, labelText: string) =>
  `<label style="display:block;margin-bottom:0.75rem"><span class="muted">${escHtml(labelText)}</span><br />
    <textarea name="${name}" rows="3" maxlength="3000" style="width:100%;font:inherit;padding:0.5rem;border:1px solid var(--field);border-radius:0.5rem;background:var(--surface);color:var(--fg)"></textarea></label>`;

/** The person's own ledger, by ownership (same rule as `/v1/orgs/:orgId/me`). */
async function renderMyRecord(
  db: D1Database,
  orgId: string,
  userId: string,
  text: ConsoleText,
  can: ReadonlySet<HrPermission>,
): Promise<string> {
  const me = await db
    .prepare(
      'SELECT id, full_name, title, department, status FROM people WHERE org_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT 1',
    )
    .bind(orgId, userId)
    .first<{ id: string; full_name: string; title: string; department: string; status: string }>();
  if (!me) return `<section class="card"><p>${escHtml(text.noPersonRecord)}</p></section>`;

  const q = (sql: string) => db.prepare(sql).bind(orgId, me.id);
  const [covenants, checkins, reviews, balances] = await db.batch([
    q(
      'SELECT * FROM amanah_covenants WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC LIMIT 20',
    ),
    q(
      'SELECT * FROM shura_checkins WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC LIMIT 20',
    ),
    q(
      'SELECT * FROM naseehah_reviews WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC LIMIT 20',
    ),
    db
      .prepare(
        `SELECT lb.year, lb.entitled_days, lb.used_days, lp.name
         FROM leave_balances lb JOIN leave_policies lp ON lp.id = lb.policy_id AND lp.org_id = lb.org_id
         WHERE lb.org_id = ? AND lb.person_id = ? ORDER BY lb.year DESC, lp.name ASC LIMIT 20`,
      )
      .bind(orgId, me.id),
  ]);
  const [policies, myRequests] = await db.batch([
    db
      .prepare('SELECT id, name FROM leave_policies WHERE org_id = ? ORDER BY name ASC')
      .bind(orgId),
    db
      .prepare(
        'SELECT id, start_date, end_date, days, status FROM leave_requests WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC LIMIT 20',
      )
      .bind(orgId, me.id),
  ]);
  const policyRows = (policies?.results ?? []) as { id: string; name: string }[];
  const requestRows = (myRequests?.results ?? []) as {
    id: string;
    start_date: string;
    end_date: string;
    days: number;
    status: string;
  }[];
  const covenantsRows = (covenants?.results ?? []) as CovenantRow[];
  const checkinsRows = (checkins?.results ?? []) as CheckinRow[];
  const reviewsRows = (reviews?.results ?? []) as ReviewRow[];
  const balancesRows = (balances?.results ?? []) as BalanceRow[];
  const base = `/v1/orgs/${encodeURIComponent(orgId)}/me`;
  const none = `<p class="muted">${escHtml(text.nothingYet)}</p>`;

  const covenantHtml = covenantsRows.length
    ? covenantsRows
        .map((cv) => {
          const mine = cv.person_acknowledged_at
            ? `<span class="badge">${escHtml(text.youAccepted)} · ${day(cv.person_acknowledged_at)}</span>`
            : postForm(
                `${base}/covenants/${encodeURIComponent(cv.id)}/acknowledge`,
                text,
                '',
                text.acknowledge,
              );
          const theirs = cv.manager_acknowledged_at
            ? `<span class="badge">${escHtml(text.managerAccepted)} · ${day(cv.manager_acknowledged_at)}</span>`
            : `<span class="badge">${escHtml(text.awaitingManager)}</span>`;
          return `<article class="card"><p class="muted">${day(cv.created_at)}</p>
            ${field(text.roleStewardship, cv.role_stewardship)}
            ${field(text.workingNorms, cv.working_norms)}
            ${field(text.orgCommitments, cv.org_commitments)}
            <p>${theirs}</p>${mine}</article>`;
        })
        .join('')
    : none;

  const checkinHtml = checkinsRows.length
    ? checkinsRows
        .map((ck) => {
          const orgSays = ck.org_kept_promises ? text.orgKept : text.orgNotKept;
          const mine =
            ck.person_responded_at !== null
              ? `<p><strong>${escHtml(text.yourView)}</strong><br />${escHtml(ck.person_org_kept_promises ? text.orgKept : text.orgNotKept)}${ck.person_note ? ` — ${escHtml(ck.person_note)}` : ''}</p>`
              : postForm(
                  `${base}/checkins/${encodeURIComponent(ck.id)}/respond`,
                  text,
                  `<fieldset style="border:none;padding:0;margin:0 0 0.75rem"><legend>${escHtml(text.keptQuestion)}</legend>
                    <label><input type="radio" name="org_kept_promises" value="true" required /> ${escHtml(text.yes)}</label>
                    <label style="margin-left:1rem"><input type="radio" name="org_kept_promises" value="false" /> ${escHtml(text.notYet)}</label>
                  </fieldset>
                  ${textarea('note', text.yourNote)}`,
                  text.send,
                  'org_kept_promises',
                );
          return `<article class="card"><p><span class="badge">${label(text, ck.milestone)}</span> <span class="muted">${day(ck.created_at)}</span></p>
            <p><strong>${escHtml(text.orgView)}</strong><br />${escHtml(orgSays)}</p>${mine}</article>`;
        })
        .join('')
    : none;

  const reviewHtml = reviewsRows.length
    ? reviewsRows
        .map((rv) => {
          const mine = rv.acknowledged_at
            ? field(text.yourReflection, rv.person_reflection) ||
              `<span class="badge">${escHtml(text.markRead)} · ${day(rv.acknowledged_at)}</span>`
            : postForm(
                `${base}/naseehah/${encodeURIComponent(rv.id)}/reflect`,
                text,
                textarea('person_reflection', text.yourReflection),
                text.markRead,
              );
          return `<article class="card"><p><span class="badge">${escHtml(rv.period)}</span></p>
            ${field(text.quwwahGrowth, rv.quwwah_growth)}
            ${field(text.amanahStewardship, rv.amanah_stewardship)}
            ${field(text.supportNeeded, rv.support_needed)}${mine}</article>`;
        })
        .join('')
    : none;

  const balanceHtml = balancesRows.length
    ? `<div class="card">${balancesRows
        .map(
          (b) =>
            `<p><strong>${escHtml(b.name)}</strong> · ${b.year}<br /><span class="muted">${escHtml(text.daysOf(b.used_days, b.entitled_days))}</span></p>`,
        )
        .join('')}</div>`
    : none;

  const leaveApi = `/v1/orgs/${encodeURIComponent(orgId)}/leave/requests`;
  const leaveForm = !can.has('hr:leave.write')
    ? ''
    : policyRows.length === 0
      ? `<p class="muted">${escHtml(text.noPolicies)}</p>`
      : `<details class="card"><summary>${escHtml(text.requestLeave)}</summary>${apiForm({
          api: leaveApi,
          extra: { person_id: me.id },
          submit: text.send,
          error: text.saveFailed,
          inner: `${select(
            'policy_id',
            text.leaveType,
            policyRows.map((p) => [p.id, p.name]),
          )}<div class="row">${input('start_date', text.from, 'date')}${input('end_date', text.to, 'date')}</div>
            <label class="field"><span>${escHtml(text.reason)}</span><textarea name="reason" maxlength="1000" rows="2"></textarea></label>`,
        })}</details>`;
  const requestHtml = requestRows.length
    ? requestRows
        .map(
          (r) =>
            `<div class="card">${escHtml(r.start_date)} → ${escHtml(r.end_date)} (${r.days}) <span class="badge">${label(text, r.status)}</span>${
              r.status === 'pending' && can.has('hr:leave.write')
                ? `<div class="inline-forms">${apiForm({
                    api: `${leaveApi}/${encodeURIComponent(r.id)}/cancel`,
                    submit: text.cancel,
                    error: text.saveFailed,
                    quiet: true,
                  })}</div>`
                : ''
            }</div>`,
        )
        .join('')
    : '';

  return `<section class="card">
      <h2 style="margin-top:0">${escHtml(me.full_name)}</h2>
      <p class="muted">${escHtml(me.title)}${me.department ? ` · ${escHtml(me.department)}` : ''} · ${label(text, me.status)}</p>
      <p><a href="${base}/export" download="hr-record.json">${escHtml(text.exportMine)}</a></p>
    </section>
    <h2>${escHtml(text.covenants)}</h2>${covenantHtml}
    <h2>${escHtml(text.checkins)}</h2>${checkinHtml}
    <h2>${escHtml(text.naseehah)}</h2>${reviewHtml}
    <h2>${escHtml(text.leaveBalances)}</h2>${balanceHtml}
    ${leaveForm}
    ${requestRows.length ? `<h2>${escHtml(text.myRequests)}</h2>${requestHtml}` : ''}`;
}

const CURRENCY_OPTIONS = ['TRY', 'EUR', 'USD', 'GBP'] as const;

const money = (minor: number, currency: string, lang: Lang) =>
  new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'tr-TR', {
    style: 'currency',
    currency,
  }).format(minor / 100);

/** One person: profile, onboarding, trust ledger (by the WP-13 rules) and pay (`hr:org.admin`). */
async function renderPerson(
  db: D1Database,
  org: OrgRow,
  personId: string,
  text: ConsoleText,
  ops: PeopleOpsText,
  dict: Dictionary,
  lang: Lang,
  can: ReadonlySet<HrPermission>,
  userId: string,
): Promise<string> {
  const langParam = lang === 'en' ? '&lang=en' : '';
  const back = `<p><a href="/app?tab=people${langParam}">${escHtml(ops.backToPeople)}</a></p>`;
  const person = await db
    .prepare(
      `SELECT p.id, p.full_name, p.email, p.title, p.department, p.employment_type, p.status,
              p.start_date, p.user_id, p.manager_id, m.full_name AS manager_name, m.user_id AS manager_user_id
       FROM people p LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
       WHERE p.id = ? AND p.org_id = ?`,
    )
    .bind(personId, org.id)
    .first<{
      id: string;
      full_name: string;
      email: string;
      title: string;
      department: string;
      employment_type: string;
      status: string;
      start_date: string;
      user_id: string | null;
      manager_id: string | null;
      manager_name: string | null;
      manager_user_id: string | null;
    }>();
  if (!person) return `${back}<p class="muted">${escHtml(text.empty.people)}</p>`;

  const api = `/v1/orgs/${encodeURIComponent(org.id)}/people/${encodeURIComponent(person.id)}`;
  const steward = can.has('hr:people.write');
  const caps = ledgerCapacities(
    { subjectId: userId, isUser: true, holdsPeopleWrite: steward },
    { userId: person.user_id, managerUserId: person.manager_user_id },
  );
  const words = dict as unknown as Record<string, string>;

  const [tasks, others, covenants, checkins, reviews, terms] = await db.batch([
    db
      .prepare(
        'SELECT id, title, category, completed_at FROM onboarding_tasks WHERE org_id = ? AND person_id = ? ORDER BY created_at ASC',
      )
      .bind(org.id, person.id),
    db
      .prepare(
        "SELECT id, full_name FROM people WHERE org_id = ? AND id != ? AND status != 'terminated' ORDER BY full_name ASC LIMIT 500",
      )
      .bind(org.id, person.id),
    db
      .prepare(
        'SELECT * FROM amanah_covenants WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
      )
      .bind(org.id, person.id),
    db
      .prepare(
        'SELECT * FROM shura_checkins WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
      )
      .bind(org.id, person.id),
    db
      .prepare(
        'SELECT * FROM naseehah_reviews WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
      )
      .bind(org.id, person.id),
    db
      .prepare(
        'SELECT currency, monthly_amount_minor, payment_day, effective_from FROM compensation_terms WHERE org_id = ? AND person_id = ? ORDER BY effective_from DESC',
      )
      .bind(org.id, person.id),
  ]);

  // Profile and edit form.
  const managerOptions: [string, string][] = [
    ['', ops.noManager],
    ...((others?.results ?? []) as { id: string; full_name: string }[]).map(
      (o): [string, string] => [o.id, o.full_name],
    ),
  ];
  const profile = `<section class="card">
    <h2 style="margin-top:0">${escHtml(person.full_name)}</h2>
    <p class="muted">${escHtml(person.title)}${person.department ? ` · ${escHtml(person.department)}` : ''} · ${escHtml(words[person.employment_type === 'contractor' ? 'contract' : person.employment_type] ?? person.employment_type)} · ${label(text, person.status)}</p>
    <p class="muted">${escHtml(person.email)} · ${escHtml(text.startDate)}: ${escHtml(person.start_date)}${person.manager_name ? ` · ${escHtml(ops.manager)}: ${escHtml(person.manager_name)}` : ''}</p>
    ${
      steward
        ? `<details><summary>${escHtml(ops.edit)}</summary>${apiForm({
            api,
            method: 'PATCH',
            submit: text.save,
            error: text.saveFailed,
            inner: `<div class="row">${input('title', text.title, 'text', `maxlength="120" value="${escHtml(person.title)}"`)}${input('department', text.department, 'text', `maxlength="80" value="${escHtml(person.department)}"`)}</div>
              <div class="row">${selectWith('manager_id', ops.manager, managerOptions, person.manager_id ?? '')}${selectWith(
                'status',
                ops.status,
                (['onboarding', 'active', 'on_leave', 'offboarding', 'terminated'] as const).map(
                  (k): [string, string] => [k, text.labels[k] ?? k],
                ),
                person.status,
              )}</div>
              ${input('user_id', text.loginUserId, 'text', `maxlength="80" value="${escHtml(person.user_id ?? '')}"`, text.loginUserIdHint)}`,
          })}</details>`
        : ''
    }
  </section>`;

  // Onboarding.
  const taskRows = (tasks?.results ?? []) as {
    id: string;
    title: string;
    completed_at: number | null;
  }[];
  const onboarding = taskRows.length
    ? `<section class="card"><h3>${escHtml(ops.onboarding)}</h3>${taskRows
        .map(
          (t) =>
            `<div class="inline-forms"><span>${t.completed_at ? '✓' : '○'} ${escHtml(t.title)}</span>${
              t.completed_at
                ? `<span class="muted">${escHtml(ops.done)} · ${day(t.completed_at)}</span>`
                : steward
                  ? apiForm({
                      api: `${api}/onboarding/${encodeURIComponent(t.id)}/complete`,
                      submit: ops.complete,
                      error: text.saveFailed,
                      quiet: true,
                    })
                  : ''
            }</div>`,
        )
        .join('')}</section>`
    : '';

  // Trust ledger.
  let ledger: string;
  if (caps.self) {
    ledger = `<section class="card"><p>${escHtml(ops.ownRecordNote)} <a href="/app?tab=me${langParam}">${escHtml(text.tabs.me)}</a></p></section>`;
  } else if (!canReadLedger(caps)) {
    ledger = `<section class="card"><p class="muted">${escHtml(ops.ledgerHidden)}</p></section>`;
  } else {
    const covRows = (covenants?.results ?? []) as {
      id: string;
      role_stewardship: string;
      working_norms: string;
      org_commitments: string;
      manager_acknowledged_at: number | null;
      person_acknowledged_at: number | null;
      created_at: number;
    }[];
    const chkRows = (checkins?.results ?? []) as {
      milestone: string;
      org_kept_promises: number;
      person_org_kept_promises: number | null;
      person_note: string;
      person_responded_at: number | null;
      person_stewardship_note: string;
      blockers_removed_note: string;
      naseehah_note: string;
      created_at: number;
    }[];
    const reviewRows = (
      (reviews?.results ?? []) as {
        author_id: string;
        period: string;
        quwwah_growth: string;
        amanah_stewardship: string;
        support_needed: string;
        person_reflection: string;
        acknowledged_at: number | null;
      }[]
    ).filter((r) =>
      canReadNaseehah(caps, { subjectId: userId, isUser: true, holdsPeopleWrite: steward }, r),
    );

    const covHtml = covRows
      .map(
        (cv) => `<article class="card"><p class="muted">${day(cv.created_at)}</p>
          ${field(text.roleStewardship, cv.role_stewardship)}
          ${field(text.workingNorms, cv.working_norms)}
          ${field(ops.orgCommitments, cv.org_commitments)}
          <p><span class="badge">${escHtml(cv.person_acknowledged_at ? `${ops.personAccepted} · ${day(cv.person_acknowledged_at)}` : ops.awaitingPerson)}</span>
          ${cv.manager_acknowledged_at ? `<span class="badge">${escHtml(text.managerAccepted)} · ${day(cv.manager_acknowledged_at)}</span>` : ''}</p>
          ${
            !cv.manager_acknowledged_at && canAcknowledgeCovenant(caps, 'manager')
              ? apiForm({
                  api: `${api}/covenants/${encodeURIComponent(cv.id)}/acknowledge`,
                  extra: { party: 'manager' },
                  submit: ops.acknowledgeForOrg,
                  error: text.saveFailed,
                  quiet: true,
                })
              : ''
          }</article>`,
      )
      .join('');
    const chkHtml = chkRows
      .map(
        (
          ck,
        ) => `<article class="card"><p><span class="badge">${label(text, ck.milestone)}</span> <span class="muted">${day(ck.created_at)}</span></p>
          <p><strong>${escHtml(text.orgView)}</strong><br />${escHtml(ck.org_kept_promises ? text.orgKept : text.orgNotKept)}</p>
          ${field(ops.stewardshipNote, ck.person_stewardship_note)}${field(ops.blockersNote, ck.blockers_removed_note)}${field(ops.naseehahNote, ck.naseehah_note)}
          <p><strong>${escHtml(ops.personAnswer)}</strong><br />${
            ck.person_responded_at !== null
              ? `${escHtml(ck.person_org_kept_promises ? text.orgKept : text.orgNotKept)}${ck.person_note ? ` — ${escHtml(ck.person_note)}` : ''}`
              : `<span class="muted">${escHtml(ops.notAnswered)}</span>`
          }</p></article>`,
      )
      .join('');
    const revHtml = reviewRows
      .map(
        (rv) => `<article class="card"><p><span class="badge">${escHtml(rv.period)}</span></p>
          ${field(text.quwwahGrowth, rv.quwwah_growth)}${field(text.amanahStewardship, rv.amanah_stewardship)}${field(text.supportNeeded, rv.support_needed)}
          ${rv.acknowledged_at ? field(ops.personAnswer, rv.person_reflection) || `<span class="badge">${escHtml(text.markRead)} · ${day(rv.acknowledged_at)}</span>` : `<p class="muted">${escHtml(ops.notAnswered)}</p>`}</article>`,
      )
      .join('');

    const forms =
      steward && canRecordAbout(caps)
        ? `<details class="card"><summary>${escHtml(ops.recordCovenant)}</summary>${apiForm({
            api: `${api}/covenants`,
            submit: text.save,
            error: text.saveFailed,
            inner: ['role_stewardship', 'working_norms', 'org_commitments']
              .map(
                (n, i) =>
                  `<label class="field"><span>${escHtml([text.roleStewardship, text.workingNorms, ops.orgCommitments][i] ?? n)}</span><textarea name="${n}" required minlength="5" maxlength="4000" rows="3"></textarea></label>`,
              )
              .join(''),
          })}</details>
          <details class="card"><summary>${escHtml(ops.recordCheckin)}</summary>${apiForm({
            api: `${api}/checkins`,
            submit: text.save,
            error: text.saveFailed,
            bool: 'org_kept_promises',
            inner: `${select(
              'milestone',
              ops.milestone,
              (['day_30', 'day_60', 'day_90', 'periodic'] as const).map((k): [string, string] => [
                k,
                text.labels[k] ?? k,
              ]),
            )}
              <fieldset style="border:none;padding:0;margin:0 0 0.75rem"><legend>${escHtml(ops.orgKeptQuestion)}</legend>
                <label><input type="radio" name="org_kept_promises" value="true" required /> ${escHtml(text.yes)}</label>
                <label style="margin-left:1rem"><input type="radio" name="org_kept_promises" value="false" /> ${escHtml(text.notYet)}</label></fieldset>
              ${textarea('person_stewardship_note', ops.stewardshipNote)}${textarea('blockers_removed_note', ops.blockersNote)}${textarea('naseehah_note', ops.naseehahNote)}`,
          })}</details>
          <details class="card"><summary>${escHtml(ops.recordNaseehah)}</summary>${apiForm({
            api: `${api}/naseehah`,
            submit: text.save,
            error: text.saveFailed,
            inner: `${input('period', ops.period, 'text', 'required minlength="2" maxlength="40"')}
              <label class="field"><span>${escHtml(text.quwwahGrowth)}</span><textarea name="quwwah_growth" required minlength="5" maxlength="4000" rows="3"></textarea></label>
              <label class="field"><span>${escHtml(text.amanahStewardship)}</span><textarea name="amanah_stewardship" required minlength="5" maxlength="4000" rows="3"></textarea></label>
              ${textarea('support_needed', text.supportNeeded)}`,
          })}</details>`
        : '';
    const none = `<p class="muted">${escHtml(text.nothingYet)}</p>`;
    ledger = `<h2>${escHtml(ops.ledger)}</h2>${forms}
      <h3>${escHtml(text.covenants)}</h3>${covHtml || none}
      <h3>${escHtml(text.checkins)}</h3>${chkHtml || none}
      <h3>${escHtml(text.naseehah)}</h3>${revHtml || none}`;
  }

  // Pay (organization admins only).
  let pay = '';
  if (can.has('hr:org.admin')) {
    const termRows = (terms?.results ?? []) as {
      currency: string;
      monthly_amount_minor: number;
      payment_day: number;
      effective_from: string;
    }[];
    pay = `<section class="card"><h3>${escHtml(ops.compensation)}</h3>${
      termRows.length
        ? termRows
            .map(
              (tr) =>
                `<p>${escHtml(money(tr.monthly_amount_minor, tr.currency, lang))} · ${escHtml(ops.paymentDay)}: ${tr.payment_day} · ${escHtml(ops.effectiveFrom)}: ${escHtml(tr.effective_from)}</p>`,
            )
            .join('')
        : `<p class="muted">${escHtml(ops.noCompensation)}</p>`
    }<details><summary>${escHtml(ops.newCompensation)}</summary>${apiForm({
      api: `${api}/compensation`,
      submit: text.save,
      error: text.saveFailed,
      number: 'monthly_amount,payment_day',
      inner: `<div class="row">${select(
        'currency',
        ops.currency,
        CURRENCY_OPTIONS.map((k): [string, string] => [k, k]),
      )}${input('monthly_amount', ops.monthlyAmount, 'number', 'required min="0" max="10000000" step="0.01"')}${input('payment_day', ops.paymentDay, 'number', 'required min="1" max="28" step="1" value="1"')}${input('effective_from', ops.effectiveFrom, 'date')}</div>`,
    })}</details></section>`;
  }

  return `${back}${profile}${onboarding}${pay}${ledger}`;
}

/** The month's payroll summary, with a CSV download (`hr:org.admin`). */
async function renderPayroll(
  db: D1Database,
  org: OrgRow,
  requestedMonth: string | undefined,
  ops: PeopleOpsText,
  dict: Dictionary,
  lang: Lang,
): Promise<string> {
  const month =
    requestedMonth && isValidMonth(requestedMonth)
      ? requestedMonth
      : new Date(systemClock.now() * 1000).toISOString().slice(0, 7);
  const summary = await loadPayrollSummary(db, org.id, month);
  const words = dict as unknown as Record<string, string>;
  const csv = `/v1/orgs/${encodeURIComponent(org.id)}/payroll/summary.csv?month=${month}`;
  const picker = `<form method="get" action="/app" class="inline-forms card">
      <input type="hidden" name="tab" value="payroll" />${lang === 'en' ? '<input type="hidden" name="lang" value="en" />' : ''}
      <label>${escHtml(ops.month)} <input type="month" name="month" value="${month}" style="width:auto" /></label>
      <button class="btn-quiet" type="submit">${escHtml(ops.show)}</button>
      <a href="${csv}" download="payroll-${month}.csv">${escHtml(ops.downloadCsv)}</a>
    </form>`;
  if (!summary.entries.length) {
    return `${picker}<p class="muted">${escHtml(ops.noPayroll)}</p>`;
  }
  const rows = summary.entries
    .map(
      (e) =>
        `<tr><td>${escHtml(e.full_name)}<br /><span class="muted">${escHtml(words[e.employment_type === 'contractor' ? 'contract' : e.employment_type] ?? e.employment_type)}</span></td>
        <td style="text-align:right">${escHtml(money(e.base_amount_minor, e.currency, lang))}</td>
        <td style="text-align:right">${e.paid_leave_days}</td><td style="text-align:right">${e.unpaid_leave_days}</td>
        <td style="text-align:right"><strong>${escHtml(money(e.net_payable_minor, e.currency, lang))}</strong></td>
        <td style="text-align:right">${e.payment_day}</td></tr>`,
    )
    .join('');
  const totals = Object.entries(summary.totals_minor_by_currency)
    .map(([cur, minor]) => escHtml(money(minor, cur, lang)))
    .join(' · ');
  return `${picker}<div class="card" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse">
      <caption class="muted" style="text-align:left;margin-bottom:0.5rem">${escHtml(month)}</caption>
      <thead><tr><th scope="col" style="text-align:left">${escHtml(ops.person)}</th><th scope="col" style="text-align:right">${escHtml(ops.basePay)}</th>
      <th scope="col" style="text-align:right">${escHtml(ops.paidLeave)}</th><th scope="col" style="text-align:right">${escHtml(ops.unpaidLeave)}</th>
      <th scope="col" style="text-align:right">${escHtml(ops.netPayable)}</th><th scope="col" style="text-align:right">${escHtml(ops.paymentDay)}</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th scope="row" style="text-align:left">${escHtml(ops.total)}</th><td colspan="5" style="text-align:right"><strong>${totals}</strong></td></tr></tfoot>
    </table></div><p class="muted">${escHtml(ops.payrollNote)}</p>`;
}

const selectWith = (
  name: string,
  labelText: string,
  options: [string, string][],
  selected: string,
): string =>
  `<label class="field"><span>${escHtml(labelText)}</span><select name="${name}">${options
    .map(
      ([v, l]) =>
        `<option value="${escHtml(v)}"${v === selected ? ' selected' : ''}>${escHtml(l)}</option>`,
    )
    .join('')}</select></label>`;
