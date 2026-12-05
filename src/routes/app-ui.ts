import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { systemClock } from '../adapters/system';
import { holds, isOrgMember, organizationsOf } from '../authz';
import { escHtml, renderPage } from '../brand';
import type { HrPermission } from '../domain/authz-manifest';
import { ASYMMETRIC_PROMPTS } from '../domain/firasah';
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
import type { CandidateStage } from '../domain/types';
import type { AppEnv } from '../http';
import { type ConsoleText, consoleText, type Dictionary, type Lang, pickLang, t } from '../i18n';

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

type Tab = 'me' | 'jobs' | 'people' | 'leave' | 'audit';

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
];

const STAFF_TABS: readonly { tab: Exclude<Tab, 'me'>; permission: HrPermission }[] = [
  { tab: 'jobs', permission: 'hr:jobs.read' },
  { tab: 'people', permission: 'hr:people.read' },
  { tab: 'leave', permission: 'hr:leave.read' },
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
  const lang = pickLang(c.req.query('lang') ?? c.req.header('accept-language'));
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
  const lang = pickLang(c.req.header('accept-language'));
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
  const lang = pickLang(queryLang ?? c.req.header('accept-language'));
  const dict = t(lang);
  const text = consoleText(lang);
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
  } else {
    contentHtml = await renderStaffTab(c.env.DB, org, tab, text, dict, lang, can, session.user_id);
  }

  const order: Tab[] = ['me', 'jobs', 'people', 'leave', 'audit'];
  const nav = order
    .filter((k) => allowed.has(k))
    .map(
      (k) =>
        `<a class="badge" style="margin-right:0.5rem;text-decoration:none;${tab === k ? 'border-color:var(--action);font-weight:600' : ''}" href="/app?tab=${k}${langParam}"${tab === k ? ' aria-current="page"' : ''}>${escHtml(text.tabs[k])}</a>`,
    )
    .join('');

  return c.html(
    page(
      lang,
      org.name,
      `<nav class="topbar">
        <a class="brandmark" href="/">${escHtml(dict.brandName)}</a>
        <span><a href="/app?tab=${tab}&lang=${lang === 'en' ? 'tr' : 'en'}">${lang === 'en' ? 'Türkçe' : 'English'}</a> ·
        <form data-api="/auth/logout" data-redirect="/" data-error="${escHtml(text.saveFailed)}" style="display:inline"><button class="linklike" type="submit">${escHtml(dict.signOut)}</button><span role="status"></span></form></span>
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
  tab: Exclude<Tab, 'me'>,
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
    const rows = await db
      .prepare(
        'SELECT full_name, title, department, status FROM people WHERE org_id = ? ORDER BY full_name ASC LIMIT 200',
      )
      .bind(orgId)
      .all<{ full_name: string; title: string; department: string; status: string }>();
    const form = can.has('hr:people.write')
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
    const list = rows.results.length
      ? rows.results
          .map(
            (p) =>
              `<div class="card"><strong>${escHtml(p.full_name)}</strong> · <span class="muted">${escHtml(p.title)}${p.department ? ` (${escHtml(p.department)})` : ''}</span> <span class="badge">${label(text, p.status)}</span></div>`,
          )
          .join('')
      : empty;
    return form + list;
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
                    quiet: k !== 'dignified_closure',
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
