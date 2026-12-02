import { Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { requirePermission } from '../authz';
import { newId } from '../crypto';
import {
  defaultOnboardingTasks,
  PERSON_STATUSES,
  validateCovenantInput,
  validateNaseehahInput,
  validatePersonInput,
  validateShuraCheckinInput,
} from '../domain/people';
import type { PersonStatus } from '../domain/types';
import { type AppEnv, getAuth, problem, readJson } from '../http';

export const peopleRoutes = new Hono<AppEnv>();

peopleRoutes.use('/v1/orgs/:orgId/people*', requireAuth);
peopleRoutes.use('/v1/orgs/:orgId/scim*', requireAuth);

interface PersonRow {
  id: string;
  org_id: string;
  user_id: string | null;
  scim_external_id: string | null;
  scim_groups_json: string;
  full_name: string;
  email: string;
  title: string;
  department: string;
  employment_type: string;
  manager_id: string | null;
  start_date: string;
  status: PersonStatus;
  created_at: number;
  updated_at: number;
}

peopleRoutes.get('/v1/orgs/:orgId/people', requirePermission('hr:people.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const status = c.req.query('status');
  const department = c.req.query('department');

  let sql = 'SELECT * FROM people WHERE org_id = ?';
  const binds: unknown[] = [orgId];
  if (status) {
    sql += ' AND status = ?';
    binds.push(status);
  }
  if (department) {
    sql += ' AND department = ?';
    binds.push(department);
  }
  sql += ' ORDER BY full_name ASC';

  const rows = await c.env.DB.prepare(sql)
    .bind(...binds)
    .all<PersonRow>();
  return c.json({ people: rows.results });
});

peopleRoutes.post('/v1/orgs/:orgId/people', requirePermission('hr:people.write'), async (c) => {
  const orgId = c.req.param('orgId');
  const auth = getAuth(c);
  const body = await readJson(c);
  if (!body) return problem(c, 400, 'invalid_json');

  const parsed = validatePersonInput(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);

  const now = systemClock.now();
  const id = newId('emp');
  const d = parsed.data;
  const scimGroupsJson = JSON.stringify(d.scim_groups ?? []);

  try {
    await c.env.DB.prepare(
      `INSERT INTO people
         (id, org_id, user_id, scim_external_id, scim_groups_json, full_name, email, title,
          department, employment_type, manager_id, start_date, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'onboarding', ?, ?)`,
    )
      .bind(
        id,
        orgId,
        d.user_id ?? null,
        d.scim_external_id ?? null,
        scimGroupsJson,
        d.full_name,
        d.email,
        d.title,
        d.department,
        d.employment_type,
        d.manager_id ?? null,
        d.start_date,
        now,
        now,
      )
      .run();
  } catch {
    return problem(c, 409, 'person_already_exists');
  }

  const tasks = defaultOnboardingTasks(d.employment_type);
  if (tasks.length > 0) {
    await c.env.DB.batch(
      tasks.map((task) =>
        c.env.DB.prepare(
          `INSERT INTO onboarding_tasks
             (id, org_id, person_id, title, category, due_date, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).bind(newId('task'), orgId, id, task.title, task.category, d.start_date, now),
      ),
    );
  }

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'person.created',
    target_type: 'person',
    target_id: id,
    detail: { employment_type: d.employment_type, tasks_created: tasks.length },
  });

  return c.json(
    { id, org_id: orgId, status: 'onboarding', onboarding_tasks: tasks.length, created_at: now },
    201,
  );
});

peopleRoutes.patch(
  '/v1/orgs/:orgId/people/:personId',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const auth = getAuth(c);

    const existing = await c.env.DB.prepare('SELECT * FROM people WHERE id = ? AND org_id = ?')
      .bind(personId, orgId)
      .first<PersonRow>();
    if (!existing) return problem(c, 404, 'person_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const nextStatus =
      typeof body.status === 'string' && PERSON_STATUSES.includes(body.status as PersonStatus)
        ? (body.status as PersonStatus)
        : existing.status;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : existing.title;
    const department =
      typeof body.department === 'string'
        ? body.department.trim().slice(0, 80)
        : existing.department;
    const managerId =
      body.manager_id === null
        ? null
        : typeof body.manager_id === 'string'
          ? body.manager_id.trim()
          : existing.manager_id;
    const userId =
      body.user_id === null
        ? null
        : typeof body.user_id === 'string'
          ? body.user_id.trim()
          : existing.user_id;
    const scimGroupsJson = Array.isArray(body.scim_groups)
      ? JSON.stringify(
          body.scim_groups.filter((g): g is string => typeof g === 'string' && g.trim().length > 0),
        )
      : existing.scim_groups_json;

    const now = systemClock.now();
    await c.env.DB.prepare(
      `UPDATE people
       SET title = ?, department = ?, manager_id = ?, user_id = ?, scim_groups_json = ?, status = ?, updated_at = ?
       WHERE id = ? AND org_id = ?`,
    )
      .bind(title, department, managerId, userId, scimGroupsJson, nextStatus, now, personId, orgId)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'person.updated',
      target_type: 'person',
      target_id: personId,
      detail: { status: nextStatus },
    });

    return c.json({ id: personId, status: nextStatus, updated_at: now });
  },
);

peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/onboarding',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM onboarding_tasks WHERE org_id = ? AND person_id = ? ORDER BY created_at ASC',
    )
      .bind(orgId, personId)
      .all();
    return c.json({ tasks: rows.results });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/onboarding/:taskId/complete',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const taskId = c.req.param('taskId');
    const auth = getAuth(c);
    const now = systemClock.now();

    const res = await c.env.DB.prepare(
      `UPDATE onboarding_tasks SET completed_at = ?, completed_by = ?
       WHERE id = ? AND person_id = ? AND org_id = ? AND completed_at IS NULL`,
    )
      .bind(now, auth.subject.id, taskId, personId, orgId)
      .run();

    if (!res.meta.changes) return problem(c, 404, 'task_not_found');

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'onboarding.task_completed',
      target_type: 'person',
      target_id: personId,
      detail: { task_id: taskId },
    });

    return c.json({ id: taskId, completed_at: now });
  },
);

/** GDPR / KVKK data portability export for a person */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/export',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const person = await c.env.DB.prepare('SELECT * FROM people WHERE id = ? AND org_id = ?')
      .bind(personId, orgId)
      .first<PersonRow>();
    if (!person) return problem(c, 404, 'person_not_found');

    const [tasks, balances, requests] = await c.env.DB.batch([
      c.env.DB.prepare('SELECT * FROM onboarding_tasks WHERE org_id = ? AND person_id = ?').bind(
        orgId,
        personId,
      ),
      c.env.DB.prepare('SELECT * FROM leave_balances WHERE org_id = ? AND person_id = ?').bind(
        orgId,
        personId,
      ),
      c.env.DB.prepare('SELECT * FROM leave_requests WHERE org_id = ? AND person_id = ?').bind(
        orgId,
        personId,
      ),
    ]);

    return c.json({
      person,
      onboarding_tasks: tasks?.results ?? [],
      leave_balances: balances?.results ?? [],
      leave_requests: requests?.results ?? [],
    });
  },
);

/** SCIM group sync for an organization */
peopleRoutes.post('/v1/orgs/:orgId/scim/sync', requirePermission('hr:org.admin'), async (c) => {
  const orgId = c.req.param('orgId');
  const auth = getAuth(c);
  const body = await readJson(c);
  if (!body || !Array.isArray(body.members)) return problem(c, 400, 'invalid_scim_payload');

  const now = systemClock.now();
  let updated = 0;

  for (const m of body.members) {
    if (!m || typeof m !== 'object') continue;
    const item = m as Record<string, unknown>;
    const userId = typeof item.user_id === 'string' ? item.user_id : null;
    const email = typeof item.email === 'string' ? item.email.toLowerCase() : null;
    const groups = Array.isArray(item.groups)
      ? item.groups.filter((g): g is string => typeof g === 'string')
      : [];

    if (!userId && !email) continue;
    const res = userId
      ? await c.env.DB.prepare(
          'UPDATE people SET scim_groups_json = ?, updated_at = ? WHERE org_id = ? AND user_id = ?',
        )
          .bind(JSON.stringify(groups), now, orgId, userId)
          .run()
      : await c.env.DB.prepare(
          'UPDATE people SET scim_groups_json = ?, updated_at = ? WHERE org_id = ? AND email = ?',
        )
          .bind(JSON.stringify(groups), now, orgId, email)
          .run();
    updated += res.meta.changes;
  }

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'scim.synced',
    target_type: 'org',
    target_id: orgId,
    detail: { updated },
  });

  return c.json({ ok: true, updated });
});

/** Amanah Covenants (clear mutual role expectations, zero gharar) */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/covenants',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM amanah_covenants WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
    )
      .bind(orgId, personId)
      .all();
    return c.json({ covenants: rows.results });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/covenants',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const auth = getAuth(c);

    const person = await c.env.DB.prepare('SELECT id FROM people WHERE id = ? AND org_id = ?')
      .bind(personId, orgId)
      .first<{ id: string }>();
    if (!person) return problem(c, 404, 'person_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');
    const parsed = validateCovenantInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('cov');
    const d = parsed.data;

    await c.env.DB.prepare(
      `INSERT INTO amanah_covenants
         (id, org_id, person_id, role_stewardship, working_norms, org_commitments, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        personId,
        d.role_stewardship,
        d.working_norms,
        d.org_commitments,
        auth.subject.id,
        now,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'covenant.created',
      target_type: 'person',
      target_id: personId,
      detail: { covenant_id: id },
    });

    return c.json({ id, person_id: personId, created_at: now }, 201);
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/covenants/:covenantId/acknowledge',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const covenantId = c.req.param('covenantId');
    const auth = getAuth(c);
    const body = await readJson(c);
    const party = body?.party;
    if (party !== 'manager' && party !== 'person') return problem(c, 422, 'invalid_party');

    const now = systemClock.now();
    const col = party === 'manager' ? 'manager_acknowledged_at' : 'person_acknowledged_at';
    const res = await c.env.DB.prepare(
      `UPDATE amanah_covenants SET ${col} = ?, updated_at = ? WHERE id = ? AND person_id = ? AND org_id = ?`,
    )
      .bind(now, now, covenantId, personId, orgId)
      .run();

    if (!res.meta.changes) return problem(c, 404, 'covenant_not_found');

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'covenant.acknowledged',
      target_type: 'person',
      target_id: personId,
      detail: { covenant_id: covenantId, party },
    });

    return c.json({ id: covenantId, party, acknowledged_at: now });
  },
);

/** Bidirectional 30/60/90-Day Shura Check-ins */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/checkins',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM shura_checkins WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
    )
      .bind(orgId, personId)
      .all();
    return c.json({ checkins: rows.results });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/checkins',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const auth = getAuth(c);

    const person = await c.env.DB.prepare('SELECT id FROM people WHERE id = ? AND org_id = ?')
      .bind(personId, orgId)
      .first<{ id: string }>();
    if (!person) return problem(c, 404, 'person_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');
    const parsed = validateShuraCheckinInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('chk');
    const d = parsed.data;

    await c.env.DB.prepare(
      `INSERT INTO shura_checkins
         (id, org_id, person_id, milestone, conducted_by, org_kept_promises,
          person_stewardship_note, blockers_removed_note, naseehah_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        personId,
        d.milestone,
        auth.subject.id,
        d.org_kept_promises ? 1 : 0,
        d.person_stewardship_note,
        d.blockers_removed_note,
        d.naseehah_note,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'shura.checkin_recorded',
      target_type: 'person',
      target_id: personId,
      detail: { milestone: d.milestone, org_kept_promises: d.org_kept_promises },
    });

    return c.json({ id, person_id: personId, milestone: d.milestone, created_at: now }, 201);
  },
);

/** Naseehah Growth & Sincere Counsel Reviews (non-ranking, private, constructive) */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/naseehah',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM naseehah_reviews WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
    )
      .bind(orgId, personId)
      .all();
    return c.json({ reviews: rows.results });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/naseehah',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const auth = getAuth(c);

    const person = await c.env.DB.prepare('SELECT id FROM people WHERE id = ? AND org_id = ?')
      .bind(personId, orgId)
      .first<{ id: string }>();
    if (!person) return problem(c, 404, 'person_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');
    const parsed = validateNaseehahInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('nas');
    const d = parsed.data;

    await c.env.DB.prepare(
      `INSERT INTO naseehah_reviews
         (id, org_id, person_id, author_id, period, quwwah_growth, amanah_stewardship,
          support_needed, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        personId,
        auth.subject.id,
        d.period,
        d.quwwah_growth,
        d.amanah_stewardship,
        d.support_needed,
        now,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'naseehah.created',
      target_type: 'person',
      target_id: personId,
      detail: { review_id: id, period: d.period },
    });

    return c.json({ id, person_id: personId, period: d.period, created_at: now }, 201);
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/naseehah/:reviewId/reflect',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const reviewId = c.req.param('reviewId');
    const auth = getAuth(c);
    const body = await readJson(c);
    const reflection =
      typeof body?.person_reflection === 'string'
        ? body.person_reflection.trim().slice(0, 4000)
        : '';

    const now = systemClock.now();
    const res = await c.env.DB.prepare(
      `UPDATE naseehah_reviews
       SET person_reflection = ?, acknowledged_at = ?, updated_at = ?
       WHERE id = ? AND person_id = ? AND org_id = ?`,
    )
      .bind(reflection, now, now, reviewId, personId, orgId)
      .run();

    if (!res.meta.changes) return problem(c, 404, 'review_not_found');

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'naseehah.reflected',
      target_type: 'person',
      target_id: personId,
      detail: { review_id: reviewId },
    });

    return c.json({ id: reviewId, acknowledged_at: now });
  },
);
