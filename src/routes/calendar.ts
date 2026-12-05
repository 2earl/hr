import { Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { buildIcs, type CalendarEvent } from '../domain/ics';
import type { AppEnv } from '../http';
import { workspaceText } from '../i18n';
import { isLang } from '../lang';
import { calendarKey } from './me';

/**
 * The private calendar link (WP-29). Calendar apps fetch it without a sign-in, so the secret in
 * the path is the only key: it is compared by hash, works only while the person's HR record is
 * still linked to the account that made it, and shows the team's leave by name only — never why,
 * never pending requests of others.
 */
export const calendarRoutes = new Hono<AppEnv>();

const FILE_RE = /^([A-Za-z0-9_-]{40,64})\.ics$/;
const DAY_S = 86_400;

calendarRoutes.get('/calendar/:file', async (c) => {
  const match = FILE_RE.exec(c.req.param('file'));
  const notFound = () =>
    c.text('Not found', 404, { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
  if (!match?.[1]) return notFound();
  const feed = await c.env.DB.prepare(
    `SELECT f.id, f.org_id, f.person_id, f.lang, f.last_used_at, p.manager_id, o.name AS org_name
     FROM calendar_feeds f
     JOIN people p ON p.id = f.person_id AND p.org_id = f.org_id AND p.user_id = f.user_id
     JOIN orgs o ON o.id = f.org_id AND o.status = 'active'
     WHERE f.token_hash = ? AND p.status != 'terminated'`,
  )
    .bind(await calendarKey(match[1]))
    .first<{
      id: string;
      org_id: string;
      person_id: string;
      lang: string;
      last_used_at: number | null;
      manager_id: string | null;
      org_name: string;
    }>();
  if (!feed) return notFound();

  const now = systemClock.now();
  const from = new Date((now - 60 * DAY_S) * 1000).toISOString().slice(0, 10);
  const to = new Date((now + 400 * DAY_S) * 1000).toISOString().slice(0, 10);
  const text = workspaceText(isLang(feed.lang) ? feed.lang : 'tr').calendar;
  const [mine, team, holidays] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT lr.id, lr.start_date, lr.end_date, lr.status, lp.name AS policy
       FROM leave_requests lr JOIN leave_policies lp ON lp.id = lr.policy_id AND lp.org_id = lr.org_id
       WHERE lr.org_id = ? AND lr.person_id = ? AND lr.status IN ('approved', 'pending')
         AND lr.end_date >= ? AND lr.start_date <= ?`,
    ).bind(feed.org_id, feed.person_id, from, to),
    // The team: their manager, people who share that manager, and their own reports.
    c.env.DB.prepare(
      `SELECT lr.id, lr.start_date, lr.end_date, p.full_name
       FROM leave_requests lr JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
       WHERE lr.org_id = ? AND lr.status = 'approved' AND lr.person_id != ?
         AND lr.end_date >= ? AND lr.start_date <= ? AND p.status != 'terminated'
         AND (p.id = ? OR (p.manager_id IS NOT NULL AND p.manager_id = ?) OR p.manager_id = ?)
       LIMIT 500`,
    ).bind(
      feed.org_id,
      feed.person_id,
      from,
      to,
      feed.manager_id ?? '',
      feed.manager_id ?? '',
      feed.person_id,
    ),
    c.env.DB.prepare(
      'SELECT id, date, name FROM org_holidays WHERE org_id = ? AND date >= ? AND date <= ?',
    ).bind(feed.org_id, from, to),
  ]);

  const events: CalendarEvent[] = [
    ...(
      (mine?.results ?? []) as {
        id: string;
        start_date: string;
        end_date: string;
        status: string;
        policy: string;
      }[]
    ).map((l) => ({
      uid: `${l.id}@hr.2earl.com`,
      start: l.start_date,
      end: l.end_date,
      summary: text.myLeave(l.policy) + (l.status === 'pending' ? text.pending : ''),
      tentative: l.status === 'pending',
      category: 'leave' as const,
    })),
    ...(
      (team?.results ?? []) as {
        id: string;
        start_date: string;
        end_date: string;
        full_name: string;
      }[]
    ).map((l) => ({
      uid: `${l.id}.team.${feed.person_id}@hr.2earl.com`,
      start: l.start_date,
      end: l.end_date,
      summary: text.away(l.full_name),
      category: 'team_leave' as const,
    })),
    ...((holidays?.results ?? []) as { id: string; date: string; name: string }[]).map((h) => ({
      uid: `${h.id}@hr.2earl.com`,
      start: h.date,
      end: h.date,
      summary: h.name,
      category: 'holiday' as const,
    })),
  ];

  // Calendar apps poll; note the use at most once an hour.
  if (feed.last_used_at === null || now - feed.last_used_at > 3600) {
    c.executionCtx.waitUntil(
      c.env.DB.prepare('UPDATE calendar_feeds SET last_used_at = ? WHERE id = ? AND org_id = ?')
        .bind(now, feed.id, feed.org_id)
        .run()
        .then(() => undefined),
    );
  }

  return c.body(buildIcs({ name: text.name(feed.org_name), stampUnixS: now, events }), 200, {
    'content-type': 'text/calendar; charset=utf-8',
    'content-disposition': 'inline; filename="hr.ics"',
    'cache-control': 'private, max-age=900',
    'x-robots-tag': 'noindex',
    'referrer-policy': 'no-referrer',
  });
});
