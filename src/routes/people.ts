import { type Context, Hono } from 'hono';
import { defaultOffboardingTasks, validateOffboarding } from '../domain/offboarding';
import { readPeopleCsv } from '../domain/people-import';
import { importSummary } from '../i18n';
import { resolveLang } from '../lang';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { requirePermission, requireStepUp } from '../authz';
import {
  canAcknowledgeCovenant,
  canReadLedger,
  canReadNaseehah,
  canRecordAbout,
  canSpeakAsPerson,
} from '../domain/trust-ledger';
import { capacitiesFor, loadLedgerPerson } from '../ledger';
import { acknowledgeCovenant, exportPersonRecord, reflectOnNaseehah } from './ledger-actions';
import { newId } from '../crypto';
import {
  defaultOnboardingTasks,
  PERSON_STATUSES,
  validateCovenantInput,
  validateNaseehahInput,
  validatePersonInput,
  validateShuraCheckinInput,
} from '../domain/people';
import type { PeopleEmploymentType, PersonStatus } from '../domain/types';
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
  if (d.user_id) {
    const taken = await c.env.DB.prepare('SELECT id FROM people WHERE org_id = ? AND user_id = ?')
      .bind(orgId, d.user_id)
      .first<{ id: string }>();
    if (taken) return problem(c, 409, 'user_already_linked');
  }
  if (d.manager_id) {
    const found = await c.env.DB.prepare('SELECT id FROM people WHERE id = ? AND org_id = ?')
      .bind(d.manager_id, orgId)
      .first<{ id: string }>();
    if (!found) return problem(c, 422, 'invalid_manager');
  }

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
    // A manager is someone else in this organization; an empty value clears it.
    const manager = managerId === '' ? null : managerId;
    if (manager !== null && manager !== existing.manager_id) {
      if (manager === personId) return problem(c, 422, 'invalid_manager');
      const found = await c.env.DB.prepare('SELECT id FROM people WHERE id = ? AND org_id = ?')
        .bind(manager, orgId)
        .first<{ id: string }>();
      if (!found) return problem(c, 422, 'invalid_manager');
    }
    // One login account is one person here: /me and the ledger depend on it.
    const linkedUser = userId === '' ? null : userId;
    if (linkedUser !== null && linkedUser !== existing.user_id) {
      const taken = await c.env.DB.prepare(
        'SELECT id FROM people WHERE org_id = ? AND user_id = ? AND id != ?',
      )
        .bind(orgId, linkedUser, personId)
        .first<{ id: string }>();
      if (taken) return problem(c, 409, 'user_already_linked');
    }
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
      .bind(
        title,
        department,
        manager,
        linkedUser,
        scimGroupsJson,
        nextStatus,
        now,
        personId,
        orgId,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'person.updated',
      target_type: 'person',
      target_id: personId,
      // Who a record belongs to decides who speaks for it: a change is always on the record.
      detail: {
        status: nextStatus,
        user_link_changed: linkedUser !== existing.user_id,
        manager_changed: manager !== existing.manager_id,
      },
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

/**
 * Import people from CSV (WP-27): valid lines are added with their onboarding tasks; the rest come
 * back with the line number and why. Existing emails are left alone. Managers are matched by email
 * after the import, so a file may list a manager below their report.
 */
peopleRoutes.post(
  '/v1/orgs/:orgId/people/import',
  requirePermission('hr:people.write'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body || typeof body.csv !== 'string') return problem(c, 400, 'invalid_json');
    if (body.csv.length > 400_000) return problem(c, 422, 'too_many_rows');
    const read = readPeopleCsv(body.csv);
    if ('error' in read) return problem(c, 422, read.error);

    const existing = await c.env.DB.prepare('SELECT email FROM people WHERE org_id = ?')
      .bind(orgId)
      .all<{ email: string }>();
    const known = new Set(existing.results.map((r) => r.email));
    const problems = [...read.problems];
    const fresh = read.rows.filter((r) => {
      if (known.has(r.person.email)) {
        problems.push({ line: r.line, error: 'already_exists' });
        return false;
      }
      return true;
    });

    const now = systemClock.now();
    const ids = new Map<string, string>();
    const statements: D1PreparedStatement[] = [];
    for (const r of fresh) {
      const id = newId('emp');
      ids.set(r.person.email, id);
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO people
             (id, org_id, user_id, scim_external_id, scim_groups_json, full_name, email, title,
              department, employment_type, manager_id, start_date, status, created_at, updated_at)
           VALUES (?, ?, NULL, NULL, '[]', ?, ?, ?, ?, ?, NULL, ?, 'onboarding', ?, ?)`,
        ).bind(
          id,
          orgId,
          r.person.full_name,
          r.person.email,
          r.person.title,
          r.person.department,
          r.person.employment_type,
          r.person.start_date,
          now,
          now,
        ),
      );
      for (const task of defaultOnboardingTasks(r.person.employment_type)) {
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO onboarding_tasks (id, org_id, person_id, title, category, due_date, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          ).bind(newId('task'), orgId, id, task.title, task.category, r.person.start_date, now),
        );
      }
    }
    for (let i = 0; i < statements.length; i += 90) {
      await c.env.DB.batch(statements.slice(i, i + 90));
    }

    // Managers by email, now that everyone in the file exists.
    const everyone = await c.env.DB.prepare('SELECT id, email FROM people WHERE org_id = ?')
      .bind(orgId)
      .all<{ id: string; email: string }>();
    const byEmail = new Map(everyone.results.map((p) => [p.email, p.id]));
    const managerUpdates: D1PreparedStatement[] = [];
    for (const r of fresh) {
      if (!r.managerEmail) continue;
      const managerId = byEmail.get(r.managerEmail);
      const personId = ids.get(r.person.email);
      if (!managerId || !personId || managerId === personId) {
        problems.push({ line: r.line, error: 'manager_not_found' });
        continue;
      }
      managerUpdates.push(
        c.env.DB.prepare('UPDATE people SET manager_id = ? WHERE id = ? AND org_id = ?').bind(
          managerId,
          personId,
          orgId,
        ),
      );
    }
    for (let i = 0; i < managerUpdates.length; i += 90) {
      await c.env.DB.batch(managerUpdates.slice(i, i + 90));
    }

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'people.imported',
      target_type: 'org',
      target_id: orgId,
      detail: { imported: fresh.length, skipped: problems.length },
    });

    problems.sort((a, b) => a.line - b.line);
    const lang = await resolveLang(c, auth.subject.type === 'user' ? auth.subject.id : null);
    return c.json({
      imported: fresh.length,
      problems,
      message: importSummary(lang, fresh.length, problems),
    });
  },
);

/** GDPR / KVKK data portability export for a person */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/export',
  // A full export holds private counsel and pay: people stewards only, after a strong sign-in.
  // The person exports their own record at `GET /v1/orgs/:orgId/me/export`.
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const person = await c.env.DB.prepare('SELECT * FROM people WHERE id = ? AND org_id = ?')
      .bind(personId, orgId)
      .first<PersonRow>();
    if (!person) return problem(c, 404, 'person_not_found');

    return c.json(await exportPersonRecord(c.env.DB, orgId, person));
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

/**
 * The trust ledger (WP-13): covenants, check-ins and Naseehah reviews are about one person.
 * `hr:people.read` lets a route be reached; who may see or act on a given person's ledger is
 * decided by `src/domain/trust-ledger.ts` (the person, their manager, people stewards).
 */
async function ledgerAccess(c: Context<AppEnv>) {
  const orgId = c.req.param('orgId') ?? '';
  const personId = c.req.param('personId') ?? '';
  const person = await loadLedgerPerson(c.env.DB, orgId, personId);
  if (!person) return { error: problem(c, 404, 'person_not_found') } as const;
  try {
    const { viewer, capacities } = await capacitiesFor(c, orgId, person);
    return { orgId, personId, person, viewer, capacities } as const;
  } catch {
    return { error: problem(c, 503, 'auth_unavailable') } as const;
  }
}

/** Amanah Covenants (clear mutual role expectations, zero gharar) */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/covenants',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canReadLedger(access.capacities)) return problem(c, 403, 'not_your_ledger');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM amanah_covenants WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
    )
      .bind(access.orgId, access.personId)
      .all();
    return c.json({ covenants: rows.results });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/covenants',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canRecordAbout(access.capacities)) return problem(c, 403, 'own_ledger');
    const { orgId, personId } = access;
    const auth = getAuth(c);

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
    const body = await readJson(c);
    const party = body?.party;
    if (party !== 'manager' && party !== 'person') return problem(c, 422, 'invalid_party');
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canAcknowledgeCovenant(access.capacities, party)) {
      return problem(c, 403, 'not_this_party');
    }
    return acknowledgeCovenant(c, access.orgId, access.personId, c.req.param('covenantId'), party);
  },
);

/** Bidirectional 30/60/90-Day Shura Check-ins */
peopleRoutes.get(
  '/v1/orgs/:orgId/people/:personId/checkins',
  requirePermission('hr:people.read', { type: 'person', param: 'personId' }),
  async (c) => {
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canReadLedger(access.capacities)) return problem(c, 403, 'not_your_ledger');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM shura_checkins WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
    )
      .bind(access.orgId, access.personId)
      .all();
    return c.json({ checkins: rows.results });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/checkins',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canRecordAbout(access.capacities)) return problem(c, 403, 'own_ledger');
    const { orgId, personId } = access;
    const auth = getAuth(c);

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
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    const rows = await c.env.DB.prepare(
      'SELECT * FROM naseehah_reviews WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
    )
      .bind(access.orgId, access.personId)
      .all<{ author_id: string }>();
    // Private counsel: each review is shown only to those who may read that review.
    const reviews = rows.results.filter((r) =>
      canReadNaseehah(access.capacities, access.viewer, r),
    );
    return c.json({ reviews });
  },
);

peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/naseehah',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canRecordAbout(access.capacities)) return problem(c, 403, 'own_ledger');
    const { orgId, personId } = access;
    const auth = getAuth(c);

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
    const access = await ledgerAccess(c);
    if ('error' in access) return access.error;
    if (!canSpeakAsPerson(access.capacities)) return problem(c, 403, 'not_this_party');
    return reflectOnNaseehah(c, access.orgId, access.personId, c.req.param('reviewId'));
  },
);

/**
 * Leaving (WP-37): the last day and a reason category, the leaving tasks, and — after the last
 * day (daily upkeep) — a closed record. Undone with DELETE while the person is still here.
 */
peopleRoutes.post(
  '/v1/orgs/:orgId/people/:personId/offboarding',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const auth = getAuth(c);
    const person = await c.env.DB.prepare(
      'SELECT start_date, employment_type, status FROM people WHERE id = ? AND org_id = ?',
    )
      .bind(personId, orgId)
      .first<{ start_date: string; employment_type: string; status: PersonStatus }>();
    if (!person) return problem(c, 404, 'person_not_found');
    if (person.status === 'terminated') return problem(c, 409, 'already_left');
    const body = (await readJson(c)) ?? {};
    const parsed = validateOffboarding(body, person.start_date);
    if (!parsed.ok) return problem(c, 422, parsed.error);
    const { end_date, reason } = parsed.data;

    const now = systemClock.now();
    const today = new Date(now * 1000).toISOString().slice(0, 10);
    const status: PersonStatus = end_date < today ? 'terminated' : 'offboarding';
    const tasks = defaultOffboardingTasks(person.employment_type as PeopleEmploymentType);
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE people SET end_date = ?, leaving_reason = ?, status = ?, updated_at = ? WHERE id = ? AND org_id = ?',
      ).bind(end_date, reason, status, now, personId, orgId),
      c.env.DB.prepare(
        "DELETE FROM onboarding_tasks WHERE org_id = ? AND person_id = ? AND phase = 'offboarding' AND completed_at IS NULL",
      ).bind(orgId, personId),
      ...tasks.map((t) =>
        c.env.DB.prepare(
          `INSERT INTO onboarding_tasks (id, org_id, person_id, title, category, due_date, phase, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'offboarding', ?)`,
        ).bind(newId('task'), orgId, personId, t.title, t.category, end_date, now),
      ),
      ...(status === 'terminated'
        ? [
            c.env.DB.prepare('DELETE FROM calendar_feeds WHERE org_id = ? AND person_id = ?').bind(
              orgId,
              personId,
            ),
          ]
        : []),
    ]);
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'person.leaving_started',
      target_type: 'person',
      target_id: personId,
      detail: { end_date, reason, status },
    });
    return c.json({ id: personId, end_date, reason, status, tasks: tasks.length });
  },
);

peopleRoutes.delete(
  '/v1/orgs/:orgId/people/:personId/offboarding',
  requirePermission('hr:people.write', { type: 'person', param: 'personId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const personId = c.req.param('personId');
    const auth = getAuth(c);
    const person = await c.env.DB.prepare(
      'SELECT status, end_date FROM people WHERE id = ? AND org_id = ?',
    )
      .bind(personId, orgId)
      .first<{ status: PersonStatus; end_date: string | null }>();
    if (!person) return problem(c, 404, 'person_not_found');
    if (!person.end_date) return problem(c, 409, 'not_leaving');
    const now = systemClock.now();
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE people SET end_date = NULL, leaving_reason = NULL, status = 'active', updated_at = ? WHERE id = ? AND org_id = ?",
      ).bind(now, personId, orgId),
      c.env.DB.prepare(
        "DELETE FROM onboarding_tasks WHERE org_id = ? AND person_id = ? AND phase = 'offboarding' AND completed_at IS NULL",
      ).bind(orgId, personId),
    ]);
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'person.leaving_undone',
      target_type: 'person',
      target_id: personId,
    });
    return c.json({ id: personId, status: 'active' });
  },
);
