import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { systemClock } from '../adapters/system';
import { holds, isOrgMember } from '../authz';
import { escHtml, renderPage } from '../brand';
import type { HrPermission } from '../domain/authz-manifest';
import type { AppEnv } from '../http';
import { type ConsoleText, consoleText, type Lang, pickLang, t } from '../i18n';

/**
 * The signed-in console (WP-15). Every tab is shown only when login allows it (fail closed: if
 * login can't be asked, nothing is shown). "My record" is the person's own ledger, reached by
 * ownership like `/v1/orgs/:orgId/me`; its forms post to those endpoints through
 * `/app/console.js` with the session's CSRF token.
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

const STAFF_TABS: readonly { tab: Exclude<Tab, 'me'>; permission: HrPermission }[] = [
  { tab: 'jobs', permission: 'hr:jobs.read' },
  { tab: 'people', permission: 'hr:people.read' },
  { tab: 'leave', permission: 'hr:leave.read' },
  { tab: 'audit', permission: 'hr:audit.read' },
];

const day = (unixSeconds: number | null | undefined) =>
  unixSeconds ? new Date(unixSeconds * 1000).toISOString().slice(0, 10) : '';

const label = (text: ConsoleText, code: string) => escHtml(text.labels[code] ?? code);

/** Served from this origin so the page's CSP (`default-src 'self'`) allows it; no inline script. */
const CONSOLE_JS = `'use strict';
(() => {
  const meta = document.querySelector('meta[name="csrf-token"]');
  const csrf = meta ? meta.getAttribute('content') : '';
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.api) return;
    event.preventDefault();
    const body = {};
    for (const [key, value] of new FormData(form)) body[key] = value;
    if (form.dataset.bool) body[form.dataset.bool] = body[form.dataset.bool] === 'true';
    const button = form.querySelector('button');
    const status = form.querySelector('[role="status"]');
    if (button) button.disabled = true;
    try {
      const res = await fetch(form.dataset.api, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify(body),
      });
      if (res.ok) { location.reload(); return; }
    } catch (_) {}
    if (status) status.textContent = form.dataset.error || '';
    if (button) button.disabled = false;
  });
})();
`;

appUiRoutes.get('/app/console.js', (c) =>
  c.body(CONSOLE_JS, 200, {
    'content-type': 'text/javascript; charset=utf-8',
    'cache-control': 'public, max-age=300',
  }),
);

function page(lang: Lang, title: string, body: string, csrf?: string): string {
  const html = renderPage(lang, title, body);
  if (!csrf) return html;
  return html
    .replace('</head>', `  <meta name="csrf-token" content="${escHtml(csrf)}" />\n</head>`)
    .replace('</body>', '  <script src="/app/console.js" defer></script>\n</body>');
}

function notice(lang: Lang, title: string, message: string): string {
  return page(lang, title, `<section class="card"><p>${escHtml(message)}</p></section>`);
}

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
  const orgId = session.org_id;
  c.header('cache-control', 'no-store');

  if (!orgId) return c.html(notice(lang, dict.brandName, text.noOrg));

  const auth = {
    subject: { type: 'user' as const, id: session.user_id },
    scopes: ['hr:console'],
    aal2At: session.aal2_at,
    ip: c.req.header('cf-connecting-ip') ?? null,
  };

  // What this person may see, decided by login. Fail closed.
  let member: boolean;
  let allowed: Set<Tab>;
  try {
    const [isMember, ...grants] = await Promise.all([
      isOrgMember(c.env, orgId, session.user_id),
      ...STAFF_TABS.map((s) => holds(c.env, auth, orgId, s.permission)),
    ]);
    member = isMember;
    allowed = new Set(STAFF_TABS.filter((_, i) => grants[i]).map((s) => s.tab));
  } catch {
    return c.html(notice(lang, dict.brandName, text.authUnavailable), 503);
  }
  if (!member) return c.html(notice(lang, dict.brandName, text.notMember), 403);
  allowed.add('me');

  const org = await c.env.DB.prepare('SELECT id, name, slug, status FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ id: string; name: string; slug: string; status: string }>();

  const requested = c.req.query('tab') as Tab | undefined;
  const tab: Tab = requested ?? 'me';
  const langParam = queryLang ? `&lang=${lang}` : '';

  let contentHtml: string;
  let status: 200 | 403 = 200;
  if (!allowed.has(tab)) {
    status = 403;
    contentHtml = `<section class="card"><p>${escHtml(text.forbiddenTab)}</p></section>`;
  } else if (tab === 'me') {
    contentHtml = await renderMyRecord(c.env.DB, orgId, session.user_id, text);
  } else {
    contentHtml = await renderStaffTab(c.env.DB, orgId, tab, text);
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
      org?.name ?? orgId,
      `<header style="margin-bottom:1.5rem">
        <h1>${escHtml(org?.name ?? orgId)}</h1>
        <p class="muted">${escHtml(dict.brandName)}${org ? ` · <a href="/careers/${escHtml(org.slug)}">/careers/${escHtml(org.slug)}</a>` : ''}</p>
        <nav style="margin-top:1rem" aria-label="${escHtml(dict.brandName)}">${nav}</nav>
      </header>
      ${contentHtml}`,
      session.csrf_token,
    ),
    status,
  );
});

async function renderStaffTab(
  db: D1Database,
  orgId: string,
  tab: Exclude<Tab, 'me'>,
  text: ConsoleText,
): Promise<string> {
  const empty = `<p class="muted">${escHtml(text.empty[tab])}</p>`;
  if (tab === 'people') {
    const rows = await db
      .prepare(
        'SELECT full_name, title, department, status FROM people WHERE org_id = ? ORDER BY full_name ASC LIMIT 50',
      )
      .bind(orgId)
      .all<{ full_name: string; title: string; department: string; status: string }>();
    return rows.results.length
      ? rows.results
          .map(
            (p) =>
              `<div class="card"><strong>${escHtml(p.full_name)}</strong> · <span class="muted">${escHtml(p.title)}${p.department ? ` (${escHtml(p.department)})` : ''}</span> <span class="badge">${label(text, p.status)}</span></div>`,
          )
          .join('')
      : empty;
  }
  if (tab === 'leave') {
    const rows = await db
      .prepare(
        `SELECT lr.start_date, lr.end_date, lr.days, lr.status, p.full_name
         FROM leave_requests lr JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
         WHERE lr.org_id = ? ORDER BY lr.created_at DESC LIMIT 50`,
      )
      .bind(orgId)
      .all<{
        start_date: string;
        end_date: string;
        days: number;
        status: string;
        full_name: string;
      }>();
    return rows.results.length
      ? rows.results
          .map(
            (r) =>
              `<div class="card"><strong>${escHtml(r.full_name)}</strong> · ${escHtml(r.start_date)} → ${escHtml(r.end_date)} (${r.days}) <span class="badge">${label(text, r.status)}</span></div>`,
          )
          .join('')
      : empty;
  }
  if (tab === 'audit') {
    const rows = await db
      .prepare(
        'SELECT seq, action, target_type, target_id, at FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 50',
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
  const rows = await db
    .prepare(
      'SELECT title, department, location, status FROM jobs WHERE org_id = ? ORDER BY created_at DESC LIMIT 50',
    )
    .bind(orgId)
    .all<{ title: string; department: string; location: string; status: string }>();
  return rows.results.length
    ? rows.results
        .map(
          (j) =>
            `<div class="card"><strong>${escHtml(j.title)}</strong> · <span class="muted">${escHtml(j.department)} · ${escHtml(j.location)}</span> <span class="badge">${label(text, j.status)}</span></div>`,
        )
        .join('')
    : empty;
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

  return `<section class="card">
      <h2 style="margin-top:0">${escHtml(me.full_name)}</h2>
      <p class="muted">${escHtml(me.title)}${me.department ? ` · ${escHtml(me.department)}` : ''} · ${label(text, me.status)}</p>
      <p><a href="${base}/export" download="hr-record.json">${escHtml(text.exportMine)}</a></p>
    </section>
    <h2>${escHtml(text.covenants)}</h2>${covenantHtml}
    <h2>${escHtml(text.checkins)}</h2>${checkinHtml}
    <h2>${escHtml(text.naseehah)}</h2>${reviewHtml}
    <h2>${escHtml(text.leaveBalances)}</h2>${balanceHtml}`;
}
