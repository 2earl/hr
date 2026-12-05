import { type Context, Hono } from 'hono';
import { deleteCookie, getCookie } from 'hono/cookie';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { AuthzUnavailable, enrolOrgInLogin, getUserOrgRole, listUserCustomerOrgs } from '../authz';
import { escHtml, renderPage } from '../brand';
import { safeEqual } from '../crypto';
import { slugify } from '../domain/recruiting';
import { type AppEnv, problem } from '../http';
import { type Dictionary, type Lang, pickLang, t } from '../i18n';

export const appUiRoutes = new Hono<AppEnv>();

const ORG_ID_RE = /^org_[A-Za-z0-9_-]{1,60}$/;

interface SessionRow {
  id: string;
  user_id: string;
  org_id: string | null;
  csrf_token: string;
  expires_at: number;
}

interface EnrolledOrgRow {
  id: string;
  name: string;
  slug: string;
  status: string;
}

async function getActiveSession(c: Context<AppEnv>): Promise<SessionRow | null> {
  const sessionId = getCookie(c, 'hr_session', 'host');
  if (!sessionId) return null;
  const now = systemClock.now();
  return c.env.DB.prepare(
    'SELECT id, user_id, org_id, csrf_token, expires_at FROM console_sessions WHERE id = ? AND expires_at > ?',
  )
    .bind(sessionId, now)
    .first<SessionRow>();
}

function signOutButton(csrfToken: string, dict: Dictionary): string {
  return `<form method="post" action="/app/logout" style="display:inline">
    <input type="hidden" name="csrf_token" value="${escHtml(csrfToken)}">
    <button type="submit" class="badge" style="cursor:pointer;background:transparent">${escHtml(dict.signOut)}</button>
  </form>`;
}

async function renderOrgPicker(
  c: Context<AppEnv>,
  session: SessionRow,
  lang: Lang,
  dict: Dictionary,
): Promise<Response> {
  let memberships: Awaited<ReturnType<typeof listUserCustomerOrgs>>;
  try {
    memberships = await listUserCustomerOrgs(c.env, session.user_id);
  } catch (err) {
    if (err instanceof AuthzUnavailable) return problem(c, 503, 'auth_unavailable');
    throw err;
  }

  const enrolledMap = new Map<string, EnrolledOrgRow>();
  if (memberships.length > 0) {
    const placeholders = memberships.map(() => '?').join(',');
    const rows = await c.env.DB.prepare(
      `SELECT id, name, slug, status FROM orgs WHERE id IN (${placeholders})`,
    )
      .bind(...memberships.map((m) => m.orgId))
      .all<EnrolledOrgRow>();
    for (const row of rows.results) enrolledMap.set(row.id, row);
  }

  const cardsHtml = memberships.length
    ? memberships
        .map((m) => {
          const existing = enrolledMap.get(m.orgId);
          if (existing) {
            const badge = existing.status === 'active' ? dict.enrolledBadge : dict.suspendedBadge;
            const action =
              existing.status === 'active'
                ? `<form method="post" action="/app/orgs/select" style="margin-top:0.75rem">
                    <input type="hidden" name="csrf_token" value="${escHtml(session.csrf_token)}">
                    <input type="hidden" name="org_id" value="${escHtml(existing.id)}">
                    <button type="submit" class="btn">${escHtml(dict.openWorkspace)}</button>
                  </form>`
                : '';
            return `<div class="card">
              <strong>${escHtml(existing.name)}</strong>
              <span class="badge">${escHtml(badge)}</span>
              <p class="muted" style="margin:0.25rem 0 0"><code>${escHtml(existing.id)}</code> · <code>/careers/${escHtml(existing.slug)}</code></p>
              ${action}
            </div>`;
          }

          const canEnrol = m.role === 'owner' || m.role === 'admin';
          const defaultSlug = slugify(m.name) || m.orgId.slice(4);
          const enrolForm = canEnrol
            ? `<form method="post" action="/app/orgs/enrol" style="margin-top:0.75rem;display:grid;gap:0.5rem">
                <input type="hidden" name="csrf_token" value="${escHtml(session.csrf_token)}">
                <input type="hidden" name="org_id" value="${escHtml(m.orgId)}">
                <label style="font-size:0.875rem">${escHtml(dict.orgNameLabel)}
                  <input name="name" value="${escHtml(m.name)}" required minlength="2" maxlength="120" style="width:100%;padding:0.4rem;margin-top:0.2rem">
                </label>
                <label style="font-size:0.875rem">${escHtml(dict.orgSlugLabel)}
                  <input name="slug" value="${escHtml(defaultSlug)}" required minlength="2" maxlength="80" style="width:100%;padding:0.4rem;margin-top:0.2rem">
                </label>
                <div><button type="submit" class="btn">${escHtml(dict.enrolOrg)}</button></div>
              </form>`
            : `<p class="muted" style="margin-top:0.5rem">${escHtml(dict.ownerAdminOnlyHint)}</p>`;

          return `<div class="card">
            <strong>${escHtml(m.name)}</strong>
            <span class="badge">${escHtml(dict.notEnrolledBadge)}</span>
            <p class="muted" style="margin:0.25rem 0 0"><code>${escHtml(m.orgId)}</code> · ${escHtml(m.role)}</p>
            ${enrolForm}
          </div>`;
        })
        .join('')
    : `<div class="card">
        <p><strong>${escHtml(dict.noOrgsYet)}</strong></p>
        <p class="muted">${escHtml(dict.createOrgHint)} <a href="${escHtml(c.env.LOGIN_ORIGIN)}">${escHtml(c.env.LOGIN_ORIGIN)}</a></p>
      </div>`;

  return c.html(
    renderPage(
      lang,
      dict.selectOrgHeading,
      `<header style="margin-bottom:1.5rem;display:flex;justify-content:space-between;align-items:flex-start;gap:1rem">
        <div>
          <h1>${escHtml(dict.selectOrgHeading)}</h1>
          <p class="muted">${escHtml(dict.selectOrgSubtitle)}</p>
        </div>
        <div>${signOutButton(session.csrf_token, dict)}</div>
      </header>
      ${cardsHtml}`,
    ),
  );
}

appUiRoutes.get('/app', async (c) => {
  const session = await getActiveSession(c);
  if (!session) return c.redirect('/auth/login?next=/app', 302);

  const lang = pickLang(c.req.query('lang') ?? c.req.header('accept-language'));
  const dict = t(lang);
  const orgId = session.org_id;
  const tab = c.req.query('tab') ?? 'jobs';

  if (!orgId || tab === 'orgs') {
    return renderOrgPicker(c, session, lang, dict);
  }

  const org = await c.env.DB.prepare('SELECT id, name, slug, status FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<EnrolledOrgRow>();
  if (!org) {
    return renderOrgPicker(c, session, lang, dict);
  }

  let contentHtml: string;
  if (tab === 'people') {
    const people = await c.env.DB.prepare(
      'SELECT id, full_name, title, department, status, start_date FROM people WHERE org_id = ? ORDER BY full_name ASC LIMIT 50',
    )
      .bind(orgId)
      .all<{
        id: string;
        full_name: string;
        title: string;
        department: string;
        status: string;
        start_date: string;
      }>();
    contentHtml = people.results.length
      ? people.results
          .map(
            (p) =>
              `<div class="card"><strong>${escHtml(p.full_name)}</strong> · <span class="muted">${escHtml(p.title)} (${escHtml(p.department)})</span> <span class="badge">${escHtml(p.status)}</span></div>`,
          )
          .join('')
      : `<p class="muted">${escHtml(dict.noPeopleYet)}</p>`;
  } else if (tab === 'leave') {
    const reqs = await c.env.DB.prepare(
      'SELECT id, person_id, start_date, end_date, days, status FROM leave_requests WHERE org_id = ? ORDER BY created_at DESC LIMIT 50',
    )
      .bind(orgId)
      .all<{
        id: string;
        person_id: string;
        start_date: string;
        end_date: string;
        days: number;
        status: string;
      }>();
    contentHtml = reqs.results.length
      ? reqs.results
          .map(
            (r) =>
              `<div class="card">${escHtml(r.start_date)} → ${escHtml(r.end_date)} (${r.days}d) <span class="badge">${escHtml(r.status)}</span></div>`,
          )
          .join('')
      : `<p class="muted">${escHtml(dict.noLeaveYet)}</p>`;
  } else if (tab === 'audit') {
    const logs = await c.env.DB.prepare(
      'SELECT seq, action, target_type, target_id, at FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 50',
    )
      .bind(orgId)
      .all<{ seq: number; action: string; target_type: string; target_id: string; at: number }>();
    contentHtml = logs.results.length
      ? logs.results
          .map(
            (l) =>
              `<div class="card">#${l.seq} <strong>${escHtml(l.action)}</strong> · <span class="muted">${escHtml(l.target_type)}:${escHtml(l.target_id)}</span></div>`,
          )
          .join('')
      : `<p class="muted">${escHtml(dict.noAuditYet)}</p>`;
  } else {
    const jobs = await c.env.DB.prepare(
      'SELECT id, title, department, location, status FROM jobs WHERE org_id = ? ORDER BY created_at DESC LIMIT 50',
    )
      .bind(orgId)
      .all<{ id: string; title: string; department: string; location: string; status: string }>();
    contentHtml = jobs.results.length
      ? jobs.results
          .map(
            (j) =>
              `<div class="card"><strong>${escHtml(j.title)}</strong> · <span class="muted">${escHtml(j.department)} · ${escHtml(j.location)}</span> <span class="badge">${escHtml(j.status)}</span></div>`,
          )
          .join('')
      : `<p class="muted">${escHtml(dict.noJobsYet)}</p>`;
  }

  const nav = ['jobs', 'people', 'leave', 'audit']
    .map(
      (k) =>
        `<a class="badge" style="margin-right:0.5rem;text-decoration:none;${tab === k ? 'border-color:var(--action);font-weight:600' : ''}" href="/app?tab=${k}">${escHtml(k)}</a>`,
    )
    .join('');

  return c.html(
    renderPage(
      lang,
      org.name,
      `<header style="margin-bottom:1.5rem">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem">
          <div>
            <h1>${escHtml(org.name)}</h1>
            <p class="muted">${escHtml(dict.brandName)} · <a href="/careers/${escHtml(org.slug)}">/careers/${escHtml(org.slug)}</a></p>
          </div>
          <div style="display:flex;gap:0.5rem;align-items:center">
            <a class="badge" style="text-decoration:none" href="/app?tab=orgs">${escHtml(dict.switchOrg)}</a>
            ${signOutButton(session.csrf_token, dict)}
          </div>
        </div>
        <nav style="margin-top:1rem">${nav}</nav>
      </header>
      ${contentHtml}`,
    ),
  );
});

appUiRoutes.post('/app/orgs/select', async (c) => {
  const session = await getActiveSession(c);
  if (!session) return c.redirect('/auth/login?next=/app', 302);

  const form = await c.req.parseBody();
  const csrf = typeof form.csrf_token === 'string' ? form.csrf_token : '';
  if (!csrf || !safeEqual(csrf, session.csrf_token)) return problem(c, 403, 'invalid_csrf');

  const orgId = typeof form.org_id === 'string' ? form.org_id.trim() : '';
  if (!ORG_ID_RE.test(orgId)) return problem(c, 422, 'invalid_org_id');

  let role: string | null;
  try {
    role = await getUserOrgRole(c.env, orgId, session.user_id);
  } catch (err) {
    if (err instanceof AuthzUnavailable) return problem(c, 503, 'auth_unavailable');
    throw err;
  }
  if (!role) return problem(c, 403, 'not_org_member');

  const org = await c.env.DB.prepare('SELECT id, status FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ id: string; status: string }>();
  if (!org) return problem(c, 404, 'org_not_found');
  if (org.status !== 'active') return problem(c, 409, 'hr_suspended');

  await c.env.DB.prepare('UPDATE console_sessions SET org_id = ?, last_seen_at = ? WHERE id = ?')
    .bind(orgId, systemClock.now(), session.id)
    .run();

  return c.redirect('/app', 302);
});

appUiRoutes.post('/app/orgs/enrol', async (c) => {
  const session = await getActiveSession(c);
  if (!session) return c.redirect('/auth/login?next=/app', 302);

  const form = await c.req.parseBody();
  const csrf = typeof form.csrf_token === 'string' ? form.csrf_token : '';
  if (!csrf || !safeEqual(csrf, session.csrf_token)) return problem(c, 403, 'invalid_csrf');

  const orgId = typeof form.org_id === 'string' ? form.org_id.trim() : '';
  const name = typeof form.name === 'string' ? form.name.trim() : '';
  const slugRaw = typeof form.slug === 'string' ? form.slug.trim() : '';
  const slug = slugRaw ? slugify(slugRaw) : slugify(name);

  if (!ORG_ID_RE.test(orgId)) return problem(c, 422, 'invalid_org_id');
  if (name.length < 2 || name.length > 120) return problem(c, 422, 'invalid_name');
  if (slug.length < 2) return problem(c, 422, 'invalid_slug');

  let enrolment: Awaited<ReturnType<typeof enrolOrgInLogin>>;
  try {
    enrolment = await enrolOrgInLogin(c.env, orgId, session.user_id);
  } catch (err) {
    if (err instanceof AuthzUnavailable) return problem(c, 503, 'auth_unavailable');
    throw err;
  }
  if (enrolment === 'not_allowed') return problem(c, 403, 'not_org_admin');
  if (enrolment === 'not_customer') return problem(c, 409, 'org_not_customer');
  if (enrolment === 'suspended') return problem(c, 409, 'hr_suspended');

  const now = systemClock.now();
  try {
    await c.env.DB.prepare(
      `INSERT INTO orgs (id, name, slug, status, created_at, updated_at)
       VALUES (?, ?, ?, 'active', ?, ?)`,
    )
      .bind(orgId, name, slug, now, now)
      .run();
  } catch {
    return problem(c, 409, 'org_already_exists');
  }

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: 'user',
    actor_id: session.user_id,
    action: 'org.enrolled',
    target_type: 'org',
    target_id: orgId,
    detail: { slug },
  });

  await c.env.DB.prepare('UPDATE console_sessions SET org_id = ?, last_seen_at = ? WHERE id = ?')
    .bind(orgId, now, session.id)
    .run();

  return c.redirect('/app', 302);
});

appUiRoutes.post('/app/logout', async (c) => {
  const session = await getActiveSession(c);
  if (session) {
    const form = await c.req.parseBody();
    const csrf = typeof form.csrf_token === 'string' ? form.csrf_token : '';
    if (!csrf || !safeEqual(csrf, session.csrf_token)) return problem(c, 403, 'invalid_csrf');
    await c.env.DB.prepare('DELETE FROM console_sessions WHERE id = ?').bind(session.id).run();
  }
  deleteCookie(c, 'hr_session', { prefix: 'host', path: '/', secure: true });
  return c.redirect('/', 302);
});
