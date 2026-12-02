import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { systemClock } from '../adapters/system';
import { escHtml, renderPage } from '../brand';
import type { AppEnv } from '../http';
import { pickLang, t } from '../i18n';

export const appUiRoutes = new Hono<AppEnv>();

interface SessionRow {
  id: string;
  user_id: string;
  org_id: string | null;
  expires_at: number;
}

appUiRoutes.get('/app', async (c) => {
  const sessionId = getCookie(c, 'hr_session', 'host');
  if (!sessionId) return c.redirect('/auth/login?next=/app', 302);

  const now = systemClock.now();
  const session = await c.env.DB.prepare(
    'SELECT id, user_id, org_id, expires_at FROM console_sessions WHERE id = ? AND expires_at > ?',
  )
    .bind(sessionId, now)
    .first<SessionRow>();
  if (!session) return c.redirect('/auth/login?next=/app', 302);

  const lang = pickLang(c.req.query('lang') ?? c.req.header('accept-language'));
  const dict = t(lang);
  const orgId = session.org_id;
  const tab = c.req.query('tab') ?? 'jobs';

  if (!orgId) {
    return c.html(
      renderPage(
        lang,
        dict.brandName,
        `<section class="card">
          <h1>${escHtml(dict.brandName)}</h1>
          <p class="muted">Signed in as <code>${escHtml(session.user_id)}</code>. Select or enrol an organization via <code>POST /v1/orgs</code>.</p>
        </section>`,
      ),
    );
  }

  const org = await c.env.DB.prepare('SELECT id, name, slug, status FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ id: string; name: string; slug: string; status: string }>();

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
      : '<p class="muted">No people records yet.</p>';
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
      : '<p class="muted">No leave requests yet.</p>';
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
      : '<p class="muted">No audit entries yet.</p>';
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
      : '<p class="muted">No job openings yet.</p>';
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
      `${org?.name ?? orgId} — ${dict.brandName}`,
      `<header style="margin-bottom:1.5rem">
        <h1>${escHtml(org?.name ?? orgId)}</h1>
        <p class="muted">${escHtml(dict.brandName)} · ${org ? `<a href="/careers/${escHtml(org.slug)}">/careers/${escHtml(org.slug)}</a>` : ''}</p>
        <nav style="margin-top:1rem">${nav}</nav>
      </header>
      ${contentHtml}`,
    ),
  );
});
