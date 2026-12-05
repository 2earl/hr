import { type Context, Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { aiConfigured } from '../ai/claude';
import { freeCareersSlug, openSetupOf, setupForm, verifyForm } from './onboarding';
import { holds, isOrgMember, organizationsOf, orgRoleOf } from '../authz';
import { escHtml, renderPage } from '../brand';
import {
  aiHelper,
  apiForm,
  dateText,
  field,
  input,
  money,
  select,
  selectWith,
  textarea,
} from '../console/forms';
import { type Section, pageHead, shell, status as statusChip } from '../console/layout';
import {
  type PageCtx,
  renderAudit,
  renderBoard,
  renderCandidate,
  renderHiring,
  renderPeople,
  renderReport,
  renderSettings,
  renderTimeOff,
  renderToday,
} from '../console/pages';
import { loadSession, recentStrongSignIn } from '../session';
import type { HrPermission } from '../domain/authz-manifest';
import {} from '../domain/firasah';
import {} from '../domain/recruiting';
import {} from '../domain/stewardship';
import {
  canAcknowledgeCovenant,
  canReadLedger,
  canReadNaseehah,
  canRecordAbout,
  ledgerCapacities,
} from '../domain/trust-ledger';
import { isValidMonth } from '../domain/payroll';
import type { AppEnv } from '../http';
import {
  type ConsoleText,
  consoleText,
  onboardingText,
  type Dictionary,
  type Lang,
  type PeopleOpsText,
  peopleOpsText,
  t,
  workspaceText,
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

/** What opens each section (login decides; the APIs behind every form check again). */
const SECTION_NEEDS: Readonly<Record<Exclude<Section, 'today' | 'me'>, readonly HrPermission[]>> = {
  jobs: ['hr:jobs.read'],
  people: ['hr:people.read'],
  leave: ['hr:leave.read'],
  payroll: ['hr:org.admin'],
  report: ['hr:org.admin', 'hr:people.write'],
  settings: ['hr:org.admin', 'hr:leave.approve'],
  audit: ['hr:audit.read'],
};

const label = (text: ConsoleText, code: string) => escHtml(text.labels[code] ?? code);

/** Pages before the workspace (choosing, setting up, refusals): brand, language and sign-out. */
function gate(c: Context<AppEnv>, lang: Lang, title: string, body: string, csrf?: string): string {
  const dict = t(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const signOut = csrf
    ? ` · <form data-api="/auth/logout" data-redirect="${escHtml(loginSignOutUrl(c.env.LOGIN_ORIGIN, clientId(c.env.ORIGIN), `${c.env.ORIGIN}/`))}" data-error="" style="display:inline"><button class="linklike" type="submit">${escHtml(dict.signOut)}</button><span role="status"></span></form>`
    : '';
  return renderPage(
    lang,
    title,
    `<header class="gate-bar"><a class="brand" href="/"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${escHtml(dict.brandName)}</a>
      <span><a href="${escHtml(c.req.path)}?lang=${other}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : 'Türkçe'}</a>${signOut}</span></header>
    <main class="gate" id="main">${body}</main>`,
    csrf ? { csrf, workspace: true } : { workspace: true },
  );
}

function notice(c: Context<AppEnv>, lang: Lang, message: string, csrf?: string): string {
  return gate(
    c,
    lang,
    t(lang).brandName,
    `<section class="panel"><div class="panel-body"><p>${escHtml(message)}</p></div></section>`,
    csrf,
  );
}

interface Membership {
  orgId: string;
  name: string;
  role: string;
  team: string | null;
}

/** Organizations HR can serve: customers, and HR's own team (not other apps' teams). */
const forHr = (orgs: Membership[]) => orgs.filter((o) => o.team === null || o.team === 'hr');

/** Which organization to open: HR's state and the person's role in each, HR-enabled first. */
async function chooser(
  c: Context<AppEnv>,
  lang: Lang,
  orgs: Membership[],
  csrf: string,
): Promise<string> {
  const text = consoleText(lang);
  const ws = workspaceText(lang);
  const ids = orgs.map((o) => o.orgId);
  const enabled = new Set<string>();
  if (ids.length) {
    const rows = await c.env.DB.prepare(
      `SELECT id FROM orgs WHERE id IN (${ids.map(() => '?').join(',')}) AND status = 'active'`,
    )
      .bind(...ids)
      .all<{ id: string }>();
    for (const r of rows.results) enabled.add(r.id);
  }
  const sorted = [...orgs].sort(
    (a, b) =>
      Number(enabled.has(b.orgId)) - Number(enabled.has(a.orgId)) ||
      a.name.localeCompare(b.name, lang),
  );
  const list = sorted
    .map(
      (
        o,
      ) => `<li><span class="ico${enabled.has(o.orgId) ? ' good' : ''}" aria-hidden="true">${escHtml(o.name.slice(0, 1).toLocaleUpperCase(lang))}</span>
        <div class="what"><strong>${escHtml(o.name)}</strong><small>${escHtml(ws.roles[o.role] ?? o.role)} · ${escHtml(o.team && !enabled.has(o.orgId) ? onboardingText(lang).teamNote : enabled.has(o.orgId) ? ws.hrOn : ws.hrOff)}</small></div>
        <form method="post" action="/app/org" class="end"><input type="hidden" name="org" value="${escHtml(o.orgId)}" /><input type="hidden" name="csrf" value="${escHtml(csrf)}" />
          <button class="btn-quiet" type="submit" aria-label="${escHtml(`${text.open}: ${o.name}`)}">${escHtml(text.open)}</button></form></li>`,
    )
    .join('');
  return gate(
    c,
    lang,
    text.chooseOrg,
    `<header class="page-head"><div><h1>${escHtml(text.chooseOrg)}</h1><p>${escHtml(ws.chooseLede)}</p></div></header>
     <section class="panel"><ul class="rows">${list}</ul></section>
     <section class="panel"><div class="panel-body"><p>${escHtml(onboardingText(lang).createNewLede)}</p><p><a class="btn-quiet" href="/app/new">${escHtml(onboardingText(lang).createNew)}</a></p></div></section>`,
    csrf,
  );
}

// A new organization for HR, with any name (WP-44).
appUiRoutes.get('/app/new', async (c) => {
  const session = await loadSession(c);
  if (!session) return c.redirect('/auth/login?next=/app/new', 302);
  const lang = await resolveLang(c, session.user_id);
  c.header('cache-control', 'no-store');
  return c.html(
    gate(
      c,
      lang,
      onboardingText(lang).newTitle,
      setupForm(lang, { mode: 'new', name: '', slug: '' }),
      session.csrf_token,
    ),
  );
});

appUiRoutes.get('/app/new/verify', async (c) => {
  const session = await loadSession(c);
  if (!session) return c.redirect('/auth/login?next=/app/new', 302);
  const lang = await resolveLang(c, session.user_id);
  c.header('cache-control', 'no-store');
  const setup = await openSetupOf(c.env.DB, c.req.query('s'), session.user_id);
  if (!setup) return c.redirect('/app/new', 303);
  return c.html(
    gate(c, lang, onboardingText(lang).verifyTitle, verifyForm(lang, setup), session.csrf_token),
  );
});

// The chooser again, to switch to another organization.
appUiRoutes.get('/app/org', async (c) => {
  const session = await loadSession(c);
  if (!session) return c.redirect('/auth/login?next=/app', 302);
  const lang = await resolveLang(c, session.user_id);
  const text = consoleText(lang);
  c.header('cache-control', 'no-store');
  let orgs: Membership[];
  try {
    orgs = forHr(await organizationsOf(c.env, session.user_id));
  } catch {
    return c.html(notice(c, lang, text.authUnavailable), 503);
  }
  if (orgs.length === 0) return c.redirect('/app', 303);
  return c.html(await chooser(c, lang, orgs, session.csrf_token));
});

// Opens the chosen organization: the session's CSRF token, and membership checked with login.
appUiRoutes.post('/app/org', async (c) => {
  const session = await loadSession(c);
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
    return c.html(notice(c, lang, text.authUnavailable, session.csrf_token), 503);
  }
  if (!member) return c.html(notice(c, lang, text.notMember, session.csrf_token), 403);
  await c.env.DB.prepare('UPDATE console_sessions SET org_id = ? WHERE id = ?')
    .bind(org, session.id)
    .run();
  return c.redirect('/app', 303);
});

appUiRoutes.get('/app', async (c) => {
  const now = systemClock.now();
  const session = await loadSession(c);
  if (!session) return c.redirect('/auth/login?next=/app', 302);

  const lang = await resolveLang(c, session.user_id);
  const dict = t(lang);
  const text = consoleText(lang);
  const ops = peopleOpsText(lang);
  let orgId = session.org_id;
  c.header('cache-control', 'no-store');

  // A sign-in that named no organization (the button on the home page): the one the person is
  // in is opened; with several they choose; with none they're told where to make one.
  if (!orgId) {
    let orgs: Membership[];
    try {
      orgs = forHr(await organizationsOf(c.env, session.user_id));
    } catch {
      return c.html(notice(c, lang, text.authUnavailable, session.csrf_token), 503);
    }
    // No organization yet: make one here, with any name.
    if (orgs.length === 0) return c.redirect('/app/new', 303);
    if (orgs.length > 1) return c.html(await chooser(c, lang, orgs, session.csrf_token));
    orgId = orgs[0]?.orgId ?? null;
    if (!orgId) return c.html(notice(c, lang, text.noOrg, session.csrf_token));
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
    return c.html(notice(c, lang, text.authUnavailable, session.csrf_token), 503);
  }
  if (!member) return c.html(notice(c, lang, text.notMember, session.csrf_token), 403);
  const allowed = new Set<Section>(['today', 'me']);
  for (const [section, needs] of Object.entries(SECTION_NEEDS) as [
    Section,
    readonly HrPermission[],
  ][]) {
    if (needs.some((p) => can.has(p))) allowed.add(section);
  }

  const org = await c.env.DB.prepare(
    'SELECT id, name, slug, status, ai_enabled FROM orgs WHERE id = ?',
  )
    .bind(orgId)
    .first<{ id: string; name: string; slug: string; status: string; ai_enabled: number }>();

  if (!org) {
    // Setting HR up: the name login knows, a free careers address, and what will happen. Only an
    // owner or admin can (login decides again when the form is sent).
    let membership: Membership | undefined;
    let role: string | null = null;
    try {
      role = await orgRoleOf(c.env, orgId, session.user_id);
      membership = (await organizationsOf(c.env, session.user_id)).find((o) => o.orgId === orgId);
    } catch {
      membership = undefined;
    }
    const ws = workspaceText(lang);
    const ot = onboardingText(lang);
    const canSetUp = role === 'owner' || role === 'admin';
    const createNew = `<section class="panel"><div class="panel-body"><p>${escHtml(ot.createNewLede)}</p><p><a class="btn" href="/app/new">${escHtml(ot.createNew)}</a> <a href="/app/org">${escHtml(text.changeOrg)}</a></p></div></section>`;
    // A team (a 2earl app's own staff group) can't be HR's customer: offer a new organization.
    const body = membership?.team
      ? `<section class="panel"><div class="panel-body"><p><strong>${escHtml(membership.name)}</strong> — ${escHtml(ot.teamNote)}</p></div></section>${createNew}`
      : canSetUp
        ? `${setupForm(lang, {
            mode: 'existing',
            orgId,
            name: membership?.name ?? '',
            slug: await freeCareersSlug(c.env.DB, membership?.name ?? ''),
          })}${createNew}`
        : `<section class="panel"><div class="panel-body"><p>${escHtml(ws.setupAskAdmin)}</p></div></section>${createNew}`;
    return c.html(gate(c, lang, text.setupTitle, body, session.csrf_token));
  }

  const requested = c.req.query('tab');
  const tab: Section =
    requested === 'audit' ||
    requested === 'jobs' ||
    requested === 'people' ||
    requested === 'leave' ||
    requested === 'payroll' ||
    requested === 'report' ||
    requested === 'settings' ||
    requested === 'me'
      ? requested
      : 'today';
  const ws = workspaceText(lang);
  const strong = recentStrongSignIn(session.aal2_at);
  const ctx: PageCtx = {
    db: c.env.DB,
    org,
    lang,
    dict,
    text,
    ops,
    ws,
    can,
    userId: session.user_id,
    now,
    strong,
    ai: aiConfigured(c.env) && org.ai_enabled === 1,
    aiKey: aiConfigured(c.env),
  };

  // The person's name rather than their account ID, where HR knows it.
  const named = await c.env.DB.prepare(
    'SELECT full_name FROM people WHERE org_id = ? AND user_id = ? LIMIT 1',
  )
    .bind(org.id, session.user_id)
    .first<{ full_name: string }>();
  const displayName = named?.full_name ?? ws.you;

  let contentHtml: string;
  let status: 200 | 403 | 404 = 200;
  let crumb = ws.nav[tab];
  const forbidden = () => {
    status = 403;
    return `<section class="panel"><div class="panel-body"><p>${escHtml(text.forbiddenTab)}</p></div></section>`;
  };
  const missing = () => {
    status = 404;
    return `<section class="panel"><div class="panel-body"><p>${escHtml(text.nothingYet)}</p></div></section>`;
  };
  const today = await renderToday(ctx);
  if (!allowed.has(tab)) {
    contentHtml = forbidden();
  } else if (tab === 'today') {
    contentHtml = today.html;
  } else if (tab === 'me') {
    contentHtml = `${pageHead(ws.nav.me)}${await renderMyRecord(c.env.DB, org.id, session.user_id, text, can, lang)}`;
  } else if (tab === 'jobs' && c.req.query('candidate')) {
    crumb = ws.candidate;
    contentHtml = can.has('hr:candidates.read')
      ? ((await renderCandidate(ctx, c.req.query('candidate') ?? '')) ?? missing())
      : forbidden();
  } else if (tab === 'jobs' && c.req.query('job')) {
    contentHtml = can.has('hr:candidates.read')
      ? ((await renderBoard(ctx, c.req.query('job') ?? '')) ?? missing())
      : forbidden();
  } else if (tab === 'jobs') {
    contentHtml = await renderHiring(ctx);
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
      strong,
      ctx.ai,
    );
  } else if (tab === 'people') {
    contentHtml = await renderPeople(ctx, addPersonForm(ctx) + importPeopleForm(ctx));
  } else if (tab === 'leave') {
    contentHtml = await renderTimeOff(ctx, c.req.query('month'));
  } else if (tab === 'payroll') {
    // Pay is shown after a strong sign-in only, the same rule as the payroll API.
    contentHtml = `${pageHead(ws.nav.payroll, ops.payrollNote)}${
      strong
        ? await renderPayroll(c.env.DB, org, c.req.query('month'), ops, dict, lang)
        : stepUpCard(ops)
    }`;
  } else if (tab === 'report') {
    contentHtml = await renderReport(ctx);
  } else if (tab === 'settings') {
    contentHtml = await renderSettings(ctx, stepUpCard(ops));
  } else {
    contentHtml = await renderAudit(ctx);
  }

  return c.html(
    renderPage(
      lang,
      `${crumb} · ${org.name}`,
      shell(
        {
          lang,
          ws,
          brandName: dict.brandName,
          org,
          current: tab,
          allowed,
          counts: { today: today.waiting },
          changeOrgLabel: text.changeOrg,
          signOut: {
            label: dict.signOut,
            redirect: loginSignOutUrl(
              c.env.LOGIN_ORIGIN,
              clientId(c.env.ORIGIN),
              `${c.env.ORIGIN}/`,
            ),
            error: text.saveFailed,
          },
          userLabel: displayName,
          crumb,
        },
        contentHtml,
      ),
      { csrf: session.csrf_token, workspace: true },
    ),
    status,
  );
});

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  ai_enabled?: number;
}

/** Add many people from CSV (people stewards). */
function importPeopleForm(ctx: PageCtx): string {
  const { ws, text, can, org } = ctx;
  if (!can.has('hr:people.write')) return '';
  return `<details class="panel"><summary class="panel-head" style="cursor:pointer"><h2>${escHtml(ws.importTitle)}</h2></summary><div class="panel-body">
    <p class="muted">${escHtml(ws.importHint)}</p><pre class="preview mono" style="overflow-x:auto">${escHtml(ws.importExample)}</pre>
    ${apiForm({
      api: `/v1/orgs/${encodeURIComponent(org.id)}/people/import`,
      submit: ws.importSubmit,
      error: text.saveFailed,
      quiet: true,
      inner: `<label class="field"><span>${escHtml(ws.importField)}</span><textarea name="csv" rows="8" required spellcheck="false" class="mono"></textarea></label>`,
    })}</div></details>`;
}

/** Add a person (people stewards). */
function addPersonForm(ctx: PageCtx): string {
  const { text, can, org } = ctx;
  if (!can.has('hr:people.write')) return '';
  const words = ctx.dict as unknown as Record<string, string>;
  return `<details class="panel"><summary class="panel-head" style="cursor:pointer"><h2>${escHtml(text.addPerson)}</h2></summary><div class="panel-body">${apiForm(
    {
      api: `/v1/orgs/${encodeURIComponent(org.id)}/people`,
      submit: text.save,
      error: text.saveFailed,
      inner: `<div class="row">${input('full_name', text.fullName, 'text', 'required minlength="2" maxlength="120"')}${input('email', text.email, 'email', 'required maxlength="180"')}</div>
      <div class="row">${input('title', text.title, 'text', 'maxlength="120"')}${input('department', text.department, 'text', 'maxlength="80"')}</div>
      <div class="row">${select(
        'employment_type',
        text.employmentType,
        (['full_time', 'part_time', 'contractor', 'intern'] as const).map((k): [string, string] => [
          k,
          words[k === 'contractor' ? 'contract' : k] ?? k,
        ]),
      )}${input('start_date', text.startDate, 'date')}</div>
      ${input('user_id', text.loginUserId, 'text', 'maxlength="80"', text.loginUserIdHint)}`,
    },
  )}</div></details>`;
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

/** The person's own ledger, by ownership (same rule as `/v1/orgs/:orgId/me`). */
async function renderMyRecord(
  db: D1Database,
  orgId: string,
  userId: string,
  text: ConsoleText,
  can: ReadonlySet<HrPermission>,
  lang: Lang,
): Promise<string> {
  const me = await db
    .prepare(
      'SELECT id, full_name, title, department, status, digest_opt_out FROM people WHERE org_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT 1',
    )
    .bind(orgId, userId)
    .first<{
      id: string;
      full_name: string;
      title: string;
      department: string;
      status: string;
      digest_opt_out: number;
    }>();
  if (!me) {
    // A people steward without a record of their own (often the owner who set HR up) makes one.
    if (!can.has('hr:people.write')) {
      return `<section class="panel"><div class="panel-body"><p>${escHtml(text.noPersonRecord)}</p></div></section>`;
    }
    const ws = workspaceText(lang);
    return `<section class="panel current"><div class="panel-head"><h2>${escHtml(ws.createSelf)}</h2></div><div class="panel-body">
      <p class="muted">${escHtml(ws.createSelfLede)}</p>${apiForm({
        api: `/v1/orgs/${encodeURIComponent(orgId)}/people`,
        submit: ws.createSelf,
        error: text.saveFailed,
        extra: { user_id: userId },
        inner: `<div class="row">${input('full_name', text.fullName, 'text', 'required minlength="2" maxlength="120" autocomplete="name"')}${input('email', text.email, 'email', 'required maxlength="180" autocomplete="email"')}</div>
          <div class="row">${input('title', text.title, 'text', 'maxlength="120"')}${input('start_date', text.startDate, 'date', `required value="${new Date(systemClock.now() * 1000).toISOString().slice(0, 10)}"`)}</div>`,
      })}</div></section>`;
  }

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
  const [policies, myRequests, feedRes] = await db.batch([
    db
      .prepare(
        'SELECT id, name, annual_days FROM leave_policies WHERE org_id = ? ORDER BY name ASC',
      )
      .bind(orgId),
    db
      .prepare(
        'SELECT id, start_date, end_date, days, status FROM leave_requests WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC LIMIT 20',
      )
      .bind(orgId, me.id),
    db
      .prepare(
        'SELECT created_at FROM calendar_feeds WHERE org_id = ? AND person_id = ? AND user_id = ?',
      )
      .bind(orgId, me.id, userId),
  ]);
  const feed = (feedRes?.results[0] as { created_at: number } | undefined) ?? null;
  const policyRows = (policies?.results ?? []) as {
    id: string;
    name: string;
    annual_days: number;
  }[];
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
            ? `<span class="badge">${escHtml(text.youAccepted)} · ${dateText(lang, cv.person_acknowledged_at)}</span>`
            : postForm(
                `${base}/covenants/${encodeURIComponent(cv.id)}/acknowledge`,
                text,
                '',
                text.acknowledge,
              );
          const theirs = cv.manager_acknowledged_at
            ? `<span class="badge">${escHtml(text.managerAccepted)} · ${dateText(lang, cv.manager_acknowledged_at)}</span>`
            : `<span class="badge">${escHtml(text.awaitingManager)}</span>`;
          return `<article class="card"><p class="muted">${dateText(lang, cv.created_at)}</p>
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
          return `<article class="card"><p><span class="badge">${label(text, ck.milestone)}</span> <span class="muted">${dateText(lang, ck.created_at)}</span></p>
            <p><strong>${escHtml(text.orgView)}</strong><br />${escHtml(orgSays)}</p>${mine}</article>`;
        })
        .join('')
    : none;

  const reviewHtml = reviewsRows.length
    ? reviewsRows
        .map((rv) => {
          const mine = rv.acknowledged_at
            ? field(text.yourReflection, rv.person_reflection) ||
              `<span class="badge">${escHtml(text.markRead)} · ${dateText(lang, rv.acknowledged_at)}</span>`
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

  // Balances as recorded; without a record yet, what each leave type grants this year.
  const year = new Date().getUTCFullYear();
  const shownBalances = balancesRows.length
    ? balancesRows
    : policyRows
        .filter((p) => p.annual_days > 0)
        .map((p) => ({ name: p.name, year, used_days: 0, entitled_days: p.annual_days }));
  const balanceHtml = shownBalances.length
    ? `<ul class="rows">${shownBalances
        .map(
          (b) =>
            `<li><span class="what"><strong>${escHtml(b.name)}</strong><small>${b.year}</small></span><span class="end">${escHtml(text.daysOf(b.used_days, b.entitled_days))}</span></li>`,
        )
        .join('')}</ul>`
    : `<div class="panel-body">${none}</div>`;

  const leaveApi = `/v1/orgs/${encodeURIComponent(orgId)}/leave/requests`;
  const leaveForm = !can.has('hr:leave.write')
    ? ''
    : policyRows.length === 0
      ? `<p class="muted">${escHtml(text.noPolicies)}</p>`
      : `<div class="panel-body" style="border-top:1px solid var(--rule)"><h3 style="margin-top:0">${escHtml(text.requestLeave)}</h3>${apiForm(
          {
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
          },
        )}</div>`;
  const requestHtml = requestRows.length
    ? requestRows
        .map(
          (r) =>
            `<li><span class="what"><strong>${dateText(lang, r.start_date)} → ${dateText(lang, r.end_date)}</strong><small>${escHtml(workspaceText(lang).report.days(r.days))} · ${label(text, r.status)}</small></span>${
              r.status === 'pending' && can.has('hr:leave.write')
                ? `<div class="inline-forms">${apiForm({
                    api: `${leaveApi}/${encodeURIComponent(r.id)}/cancel`,
                    submit: text.cancel,
                    error: text.saveFailed,
                    quiet: true,
                  })}</div>`
                : ''
            }</li>`,
        )
        .join('')
    : '';

  return `<section class="card">
      <h2 style="margin-top:0">${escHtml(me.full_name)}</h2>
      <p class="muted">${escHtml(me.title)}${me.department ? ` · ${escHtml(me.department)}` : ''} · ${label(text, me.status)}</p>
      <p><a href="${base}/export" download="hr-record.json">${escHtml(text.exportMine)}</a></p>
    </section>
    <section class="panel"><div class="panel-head"><h2>${escHtml(text.leaveBalances)}</h2></div>${balanceHtml}
      ${requestRows.length ? `<div class="panel-body" style="border-top:1px solid var(--rule)"><h3 style="margin-top:0">${escHtml(text.myRequests)}</h3><ul class="rows">${requestHtml}</ul></div>` : ''}
      ${leaveForm}</section>
    ${
      covenantsRows.length || checkinsRows.length || reviewsRows.length
        ? `${covenantsRows.length ? `<h2>${escHtml(text.covenants)}</h2>${covenantHtml}` : ''}
           ${checkinsRows.length ? `<h2>${escHtml(text.checkins)}</h2>${checkinHtml}` : ''}
           ${reviewsRows.length ? `<h2>${escHtml(text.naseehah)}</h2>${reviewHtml}` : ''}`
        : `<section class="card"><p class="muted" style="margin:0">${escHtml(workspaceText(lang).ledgerEmpty)}</p></section>`
    }
    ${calendarPanel(lang, text, base, feed?.created_at ?? null)}
    ${digestPanel(lang, text, base, me.digest_opt_out !== 1)}`;
}

/** The weekday email of what one owes: the person's own switch (WP-38). */
function digestPanel(lang: Lang, text: ConsoleText, base: string, enabled: boolean): string {
  const d = workspaceText(lang).digest;
  return `<section class="panel"><div class="panel-head"><h2>${escHtml(d.heading)}</h2>${statusChip(enabled ? d.on : d.off, enabled ? 'good' : undefined)}</div><div class="panel-body">
    <p class="muted">${escHtml(d.lede)}</p>${apiForm({
      api: `${base}/digest`,
      submit: enabled ? d.turnOff : d.turnOn,
      error: text.saveFailed,
      extra: { enabled: !enabled },
      quiet: enabled,
    })}</div></section>`;
}

/** The private calendar link: made, replaced or turned off by the person only (WP-29). */
function calendarPanel(lang: Lang, text: ConsoleText, base: string, createdAt: number | null) {
  const cal = workspaceText(lang).calendar;
  const make = apiForm({
    api: `${base}/calendar-feed`,
    submit: createdAt === null ? cal.create : cal.replace,
    error: text.saveFailed,
    quiet: true,
    success: cal.created,
    reveal: cal.copyHint,
    revealOpen: cal.open,
  });
  const stop =
    createdAt === null
      ? ''
      : apiForm({
          api: `${base}/calendar-feed`,
          method: 'DELETE',
          submit: cal.stop,
          error: text.saveFailed,
          quiet: true,
          confirm: cal.confirmStop,
        });
  return `<section class="panel" id="calendar"><div class="panel-head"><h2>${escHtml(cal.heading)}</h2></div><div class="panel-body">
    <p class="muted">${escHtml(cal.lede)}</p>${createdAt === null ? '' : `<p>${escHtml(cal.activeSince(dateText(lang, createdAt)))}</p>`}
    <div class="inline-forms">${make}${stop}</div></div></section>`;
}

const CURRENCY_OPTIONS = ['TRY', 'EUR', 'USD', 'GBP'] as const;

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
  strong: boolean,
  ai = false,
): Promise<string> {
  const ws = workspaceText(lang);
  const langParam = lang === 'en' ? '&lang=en' : '';
  const back = `<p><a href="/app?tab=people${langParam}">${escHtml(ops.backToPeople)}</a></p>`;
  const person = await db
    .prepare(
      `SELECT p.id, p.full_name, p.email, p.title, p.department, p.employment_type, p.status,
              p.start_date, p.end_date, p.leaving_reason, p.user_id, p.manager_id,
              m.full_name AS manager_name, m.user_id AS manager_user_id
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
      end_date: string | null;
      leaving_reason: string | null;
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
        'SELECT id, title, category, completed_at, phase FROM onboarding_tasks WHERE org_id = ? AND person_id = ? ORDER BY created_at ASC',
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
    <p class="muted">${escHtml(person.email)} · ${escHtml(text.startDate)}: ${dateText(lang, person.start_date)}${person.manager_name ? ` · ${escHtml(ops.manager)}: ${escHtml(person.manager_name)}` : ''}</p>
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

  // Onboarding and leaving tasks.
  const taskRows = (tasks?.results ?? []) as {
    id: string;
    title: string;
    completed_at: number | null;
    phase: string;
  }[];
  const taskList = (heading: string, list: typeof taskRows) =>
    list.length
      ? `<section class="card"><h3>${escHtml(heading)}</h3>${list
          .map(
            (t) =>
              `<div class="inline-forms"><span>${t.completed_at ? '✓' : '○'} ${escHtml(t.title)}</span>${
                t.completed_at
                  ? `<span class="muted">${escHtml(ops.done)} · ${dateText(lang, t.completed_at)}</span>`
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
  const onboarding =
    taskList(
      ops.offboarding,
      taskRows.filter((t) => t.phase === 'offboarding'),
    ) +
    taskList(
      ops.onboarding,
      taskRows.filter((t) => t.phase !== 'offboarding'),
    );

  // Leaving: started by a people steward; a certificate of employment once there is a last day.
  const reasonWord = (r: string | null) => (r ? (ops.leavingReasons[r] ?? r) : '');
  const leaving = !steward
    ? person.end_date
      ? `<section class="card"><p>${escHtml(ops.leavingOn(dateText(lang, person.end_date), reasonWord(person.leaving_reason)))}</p></section>`
      : ''
    : person.end_date
      ? `<section class="card"><h3>${escHtml(ops.leaving)}</h3><p>${escHtml(ops.leavingOn(dateText(lang, person.end_date), reasonWord(person.leaving_reason)))}</p>
         <div class="inline-forms">${
           person.employment_type !== 'contractor'
             ? `<a class="btn-quiet" href="/app/people/${encodeURIComponent(person.id)}/certificate${lang === 'en' ? '?lang=en' : ''}">${escHtml(ops.certificate)}</a>`
             : ''
         }${
           person.status !== 'terminated'
             ? apiForm({
                 api: `${api}/offboarding`,
                 method: 'DELETE',
                 submit: ops.cancelLeaving,
                 error: text.saveFailed,
                 quiet: true,
               })
             : ''
         }</div></section>`
      : `<details class="card"><summary>${escHtml(ops.startLeaving)}</summary>${apiForm({
          api: `${api}/offboarding`,
          submit: ops.startLeaving,
          error: text.saveFailed,
          confirm: ops.confirmLeaving,
          inner: `<div class="row">${input('end_date', ops.lastDay, 'date', 'required')}${select(
            'reason',
            ops.leavingReason,
            Object.entries(ops.leavingReasons),
          )}</div>`,
        })}</details>`;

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
        (cv) => `<article class="card"><p class="muted">${dateText(lang, cv.created_at)}</p>
          ${field(text.roleStewardship, cv.role_stewardship)}
          ${field(text.workingNorms, cv.working_norms)}
          ${field(ops.orgCommitments, cv.org_commitments)}
          <p><span class="badge">${escHtml(cv.person_acknowledged_at ? `${ops.personAccepted} · ${dateText(lang, cv.person_acknowledged_at)}` : ops.awaitingPerson)}</span>
          ${cv.manager_acknowledged_at ? `<span class="badge">${escHtml(text.managerAccepted)} · ${dateText(lang, cv.manager_acknowledged_at)}</span>` : ''}</p>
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
        ) => `<article class="card"><p><span class="badge">${label(text, ck.milestone)}</span> <span class="muted">${dateText(lang, ck.created_at)}</span></p>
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
          ${rv.acknowledged_at ? field(ops.personAnswer, rv.person_reflection) || `<span class="badge">${escHtml(text.markRead)} · ${dateText(lang, rv.acknowledged_at)}</span>` : `<p class="muted">${escHtml(ops.notAnswered)}</p>`}</article>`,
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
          })}${
            ai
              ? aiHelper({
                  id: 'counsel-tone',
                  title: ws.ai.toneTitle,
                  lede: ws.ai.toneLede,
                  badge: ws.ai.badge,
                  resultLabel: ws.ai.result,
                  api: `/v1/orgs/${encodeURIComponent(org.id)}/ai/counsel-tone`,
                  submit: ws.ai.toneSubmit,
                  error: text.saveFailed,
                  extra: { person_id: personId, lang },
                  inner: `<label class="field"><span>${escHtml(ws.ai.toneInput)}</span><textarea name="text" rows="4" required minlength="10" maxlength="6000"></textarea></label>`,
                })
              : ''
          }</details>`
        : '';
    const none = `<p class="muted">${escHtml(text.nothingYet)}</p>`;
    // What is on record first; the ways to add to it after.
    const records = [
      [text.covenants, covHtml],
      [text.checkins, chkHtml],
      [text.naseehah, revHtml],
    ]
      .filter(([, html]) => html)
      .map(([h, html]) => `<h3>${escHtml(h ?? '')}</h3>${html ?? ''}`)
      .join('');
    ledger = `<h2>${escHtml(ops.ledger)}</h2>${records || none}${forms}`;
  }

  // Pay (organization admins only).
  let pay = '';
  if (can.has('hr:org.admin') && !strong) {
    pay = stepUpCard(ops);
  } else if (can.has('hr:org.admin')) {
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

  return `${back}${profile}${leaving}${onboarding}${pay}${ledger}`;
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
        <td style="text-align:right">${e.paid_leave_days}</td><td style="text-align:right">${e.unpaid_leave_days}</td><td style="text-align:right">${e.payable_days}</td>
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
      <th scope="col" style="text-align:right">${escHtml(ops.paidLeave)}</th><th scope="col" style="text-align:right">${escHtml(ops.unpaidLeave)}</th><th scope="col" style="text-align:right">${escHtml(ops.payableDays)}</th>
      <th scope="col" style="text-align:right">${escHtml(ops.netPayable)}</th><th scope="col" style="text-align:right">${escHtml(ops.paymentDay)}</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th scope="row" style="text-align:left">${escHtml(ops.total)}</th><td colspan="5" style="text-align:right"><strong>${totals}</strong></td></tr></tfoot>
    </table></div><p class="muted">${escHtml(ops.payrollNote)}</p>`;
}

/** Pay needs a recent strong sign-in (AAL2); this offers it. */
function stepUpCard(ops: PeopleOpsText): string {
  return `<section class="card"><p>${escHtml(ops.stepUpBody)}</p><p><a class="btn" href="/auth/login?aal2=1&next=/app">${escHtml(ops.stepUp)}</a></p></section>`;
}

/**
 * A certificate of employment (çalışma belgesi, İş Kanunu md. 28) for someone with a last day:
 * a printable page for people stewards, with nothing about why they left or how they worked.
 */
appUiRoutes.get('/app/people/:personId/certificate', async (c) => {
  const session = await loadSession(c);
  if (!session?.org_id) return c.redirect('/auth/login?next=/app', 302);
  c.header('cache-control', 'no-store');
  const lang = await resolveLang(c, session.user_id);
  const ops = peopleOpsText(lang);
  const orgId = session.org_id;
  const auth = {
    subject: { type: 'user' as const, id: session.user_id },
    scopes: ['hr:console'],
    aal2At: session.aal2_at,
    ip: c.req.header('cf-connecting-ip') ?? null,
  };
  try {
    if (!(await holds(c.env, auth, orgId, 'hr:people.write'))) {
      return c.html(notice(c, lang, consoleText(lang).forbiddenTab, session.csrf_token), 403);
    }
  } catch {
    return c.html(notice(c, lang, consoleText(lang).authUnavailable, session.csrf_token), 503);
  }
  const p = await c.env.DB.prepare(
    `SELECT p.full_name, p.title, p.start_date, p.end_date, o.name AS org_name
     FROM people p JOIN orgs o ON o.id = p.org_id
     WHERE p.id = ? AND p.org_id = ? AND p.end_date IS NOT NULL`,
  )
    .bind(c.req.param('personId'), orgId)
    .first<{
      full_name: string;
      title: string;
      start_date: string;
      end_date: string;
      org_name: string;
    }>();
  if (!p) return c.html(notice(c, lang, consoleText(lang).nothingYet, session.csrf_token), 404);
  const body = `<article class="card certificate" style="max-width:40rem;margin:2rem auto;padding:2.5rem">
    <p style="text-align:right" class="muted">${escHtml(p.org_name)}</p>
    <h1 style="text-align:center;letter-spacing:0.08em">${escHtml(ops.certificateTitle)}</h1>
    <p style="line-height:1.8">${escHtml(ops.certificateBody(p.full_name, p.title, dateText(lang, p.start_date), dateText(lang, p.end_date), p.org_name))}</p>
    <p style="margin-top:4rem" class="muted">${escHtml(ops.certificatePlace)}</p>
  </article>
  <p class="no-print" style="text-align:center"><button class="btn" type="button" data-print>${escHtml(ops.print)}</button></p>`;
  return c.html(renderPage(lang, ops.certificate, body, { forms: true, csrf: session.csrf_token }));
});
