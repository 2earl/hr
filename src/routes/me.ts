import { type Context, Hono } from 'hono';
import { requireAuth } from '../auth/oidc';
import { isOrgMember } from '../authz';
import { type AppEnv, getAuth, problem } from '../http';
import {
  acknowledgeCovenant,
  exportPersonRecord,
  reflectOnNaseehah,
  respondToCheckin,
} from './ledger-actions';

/**
 * The person's own HR record (WP-13). Access is by ownership, not by an HR role: the caller is a
 * user, login says they belong to the organization (fail closed), and HR's record for them is
 * linked to their login account. Nobody else reaches these routes for them, and they reach no
 * one else's.
 */
export const meRoutes = new Hono<AppEnv>();

meRoutes.use('/v1/orgs/:orgId/me', requireAuth);
meRoutes.use('/v1/orgs/:orgId/me/*', requireAuth);

interface MeRow {
  id: string;
  org_id: string;
  user_id: string;
  full_name: string;
  email: string;
  title: string;
  department: string;
  employment_type: string;
  manager_id: string | null;
  start_date: string;
  status: string;
}

async function loadMe(c: Context<AppEnv>): Promise<{ orgId: string; me: MeRow } | Response> {
  const auth = getAuth(c);
  const orgId = c.req.param('orgId') ?? '';
  if (auth.subject.type !== 'user') return problem(c, 403, 'people_only');
  if (auth.orgId && auth.orgId !== orgId) return problem(c, 403, 'org_mismatch');
  try {
    if (!(await isOrgMember(c.env, orgId, auth.subject.id))) return problem(c, 403, 'not_member');
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }
  const me = await c.env.DB.prepare(
    `SELECT id, org_id, user_id, full_name, email, title, department, employment_type,
            manager_id, start_date, status
     FROM people WHERE org_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT 1`,
  )
    .bind(orgId, auth.subject.id)
    .first<MeRow>();
  if (!me) return problem(c, 404, 'no_person_record');
  return { orgId, me };
}

meRoutes.get('/v1/orgs/:orgId/me', async (c) => {
  const found = await loadMe(c);
  if (found instanceof Response) return found;
  const { orgId, me } = found;
  const q = (sql: string) => c.env.DB.prepare(sql).bind(orgId, me.id);
  const [covenants, checkins, reviews, balances] = await c.env.DB.batch([
    q('SELECT * FROM amanah_covenants WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC'),
    q('SELECT * FROM shura_checkins WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC'),
    q('SELECT * FROM naseehah_reviews WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC'),
    q('SELECT * FROM leave_balances WHERE org_id = ? AND person_id = ? ORDER BY year DESC'),
  ]);
  return c.json({
    person: me,
    covenants: covenants?.results ?? [],
    checkins: checkins?.results ?? [],
    naseehah_reviews: reviews?.results ?? [],
    leave_balances: balances?.results ?? [],
  });
});

meRoutes.get('/v1/orgs/:orgId/me/export', async (c) => {
  const found = await loadMe(c);
  if (found instanceof Response) return found;
  const person = await c.env.DB.prepare('SELECT * FROM people WHERE id = ? AND org_id = ?')
    .bind(found.me.id, found.orgId)
    .first<{ id: string }>();
  if (!person) return problem(c, 404, 'no_person_record');
  return c.json(await exportPersonRecord(c.env.DB, found.orgId, person));
});

meRoutes.post('/v1/orgs/:orgId/me/covenants/:covenantId/acknowledge', async (c) => {
  const found = await loadMe(c);
  if (found instanceof Response) return found;
  return acknowledgeCovenant(c, found.orgId, found.me.id, c.req.param('covenantId'), 'person');
});

meRoutes.post('/v1/orgs/:orgId/me/naseehah/:reviewId/reflect', async (c) => {
  const found = await loadMe(c);
  if (found instanceof Response) return found;
  return reflectOnNaseehah(c, found.orgId, found.me.id, c.req.param('reviewId'));
});

meRoutes.post('/v1/orgs/:orgId/me/checkins/:checkinId/respond', async (c) => {
  const found = await loadMe(c);
  if (found instanceof Response) return found;
  return respondToCheckin(c, found.orgId, found.me.id, c.req.param('checkinId'));
});
