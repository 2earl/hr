import { Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { requirePermission } from '../authz';
import { newId } from '../crypto';
import {
  computeRemainingLeaveDays,
  LEAVE_TYPES,
  validateLeaveRequestInput,
} from '../domain/people';
import type { LeaveType } from '../domain/types';
import { type AppEnv, getAuth, problem, readJson } from '../http';

export const leaveRoutes = new Hono<AppEnv>();

leaveRoutes.use('/v1/orgs/:orgId/leave/*', requireAuth);

leaveRoutes.get('/v1/orgs/:orgId/leave/policies', requirePermission('hr:leave.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const rows = await c.env.DB.prepare(
    'SELECT * FROM leave_policies WHERE org_id = ? ORDER BY name ASC',
  )
    .bind(orgId)
    .all();
  return c.json({ policies: rows.results });
});

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/policies',
  requirePermission('hr:leave.approve'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const leaveType = body.leave_type;
    const annualDays = body.annual_days;
    const requiresApproval = body.requires_approval === false ? 0 : 1;

    if (name.length < 2 || name.length > 80) return problem(c, 422, 'invalid_name');
    if (typeof leaveType !== 'string' || !LEAVE_TYPES.includes(leaveType as LeaveType)) {
      return problem(c, 422, 'invalid_leave_type');
    }
    if (
      typeof annualDays !== 'number' ||
      !Number.isFinite(annualDays) ||
      annualDays < 0 ||
      annualDays > 365
    ) {
      return problem(c, 422, 'invalid_annual_days');
    }

    const now = systemClock.now();
    const id = newId('lp');
    await c.env.DB.prepare(
      `INSERT INTO leave_policies (id, org_id, name, leave_type, annual_days, requires_approval, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, orgId, name, leaveType, annualDays, requiresApproval, now)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'leave.policy_created',
      target_type: 'leave_policy',
      target_id: id,
      detail: { leave_type: leaveType, annual_days: annualDays },
    });

    return c.json({ id, org_id: orgId, name, leave_type: leaveType, annual_days: annualDays }, 201);
  },
);

leaveRoutes.get('/v1/orgs/:orgId/leave/balances', requirePermission('hr:leave.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const personId = c.req.query('person_id');
  const year = Number(c.req.query('year') ?? new Date(systemClock.now() * 1000).getUTCFullYear());

  const stmt = personId
    ? c.env.DB.prepare(
        'SELECT * FROM leave_balances WHERE org_id = ? AND person_id = ? AND year = ?',
      ).bind(orgId, personId, year)
    : c.env.DB.prepare('SELECT * FROM leave_balances WHERE org_id = ? AND year = ?').bind(
        orgId,
        year,
      );

  const rows = await stmt.all<{
    id: string;
    person_id: string;
    policy_id: string;
    year: number;
    entitled_days: number;
    used_days: number;
  }>();

  return c.json({
    balances: rows.results.map((b) => ({
      ...b,
      remaining_days: computeRemainingLeaveDays(b.entitled_days, b.used_days),
    })),
  });
});

leaveRoutes.get('/v1/orgs/:orgId/leave/requests', requirePermission('hr:leave.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const rows = await c.env.DB.prepare(
    'SELECT * FROM leave_requests WHERE org_id = ? ORDER BY created_at DESC',
  )
    .bind(orgId)
    .all();
  return c.json({ requests: rows.results });
});

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/requests',
  requirePermission('hr:leave.write'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const parsed = validateLeaveRequestInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const d = parsed.data;
    const now = systemClock.now();
    const id = newId('lr');

    await c.env.DB.prepare(
      `INSERT INTO leave_requests
         (id, org_id, person_id, policy_id, start_date, end_date, days, status, reason, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        d.person_id,
        d.policy_id,
        d.start_date,
        d.end_date,
        d.days,
        d.reason,
        now,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'leave.requested',
      target_type: 'leave_request',
      target_id: id,
      detail: { person_id: d.person_id, days: d.days },
    });

    return c.json({ id, status: 'pending', created_at: now }, 201);
  },
);

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/requests/:requestId/decision',
  requirePermission('hr:leave.approve', { type: 'leave_request', param: 'requestId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const requestId = c.req.param('requestId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body || (body.decision !== 'approved' && body.decision !== 'rejected')) {
      return problem(c, 422, 'invalid_decision');
    }

    const reqRow = await c.env.DB.prepare(
      'SELECT * FROM leave_requests WHERE id = ? AND org_id = ?',
    )
      .bind(requestId, orgId)
      .first<{
        id: string;
        person_id: string;
        policy_id: string;
        start_date: string;
        days: number;
        status: string;
      }>();
    if (!reqRow) return problem(c, 404, 'leave_request_not_found');
    if (reqRow.status !== 'pending') return problem(c, 409, 'leave_request_already_decided');

    const now = systemClock.now();
    const decision = body.decision;

    await c.env.DB.prepare(
      'UPDATE leave_requests SET status = ?, reviewer_id = ?, reviewed_at = ?, updated_at = ? WHERE id = ? AND org_id = ?',
    )
      .bind(decision, auth.subject.id, now, now, requestId, orgId)
      .run();

    if (decision === 'approved') {
      const year = Number(reqRow.start_date.slice(0, 4));
      await c.env.DB.prepare(
        `UPDATE leave_balances SET used_days = used_days + ?
         WHERE org_id = ? AND person_id = ? AND policy_id = ? AND year = ?`,
      )
        .bind(reqRow.days, orgId, reqRow.person_id, reqRow.policy_id, year)
        .run();
    }

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: `leave.${decision}`,
      target_type: 'leave_request',
      target_id: requestId,
      detail: { person_id: reqRow.person_id, days: reqRow.days },
    });

    return c.json({ id: requestId, status: decision, reviewed_at: now });
  },
);

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/balances',
  requirePermission('hr:leave.approve'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const personId = typeof body.person_id === 'string' ? body.person_id.trim() : '';
    const policyId = typeof body.policy_id === 'string' ? body.policy_id.trim() : '';
    const year = body.year;
    const entitledDays = body.entitled_days;

    if (!personId || !policyId) return problem(c, 422, 'invalid_ids');
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 2020 || year > 2100) {
      return problem(c, 422, 'invalid_year');
    }
    if (
      typeof entitledDays !== 'number' ||
      !Number.isFinite(entitledDays) ||
      entitledDays < 0 ||
      entitledDays > 365
    ) {
      return problem(c, 422, 'invalid_entitled_days');
    }

    const id = newId('lb');
    await c.env.DB.prepare(
      `INSERT INTO leave_balances (id, org_id, person_id, policy_id, year, entitled_days, used_days)
       VALUES (?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(person_id, policy_id, year) DO UPDATE SET entitled_days = excluded.entitled_days`,
    )
      .bind(id, orgId, personId, policyId, year, entitledDays)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: systemClock.now(),
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'leave.balance_set',
      target_type: 'person',
      target_id: personId,
      detail: { policy_id: policyId, year, entitled_days: entitledDays },
    });

    return c.json(
      { person_id: personId, policy_id: policyId, year, entitled_days: entitledDays },
      201,
    );
  },
);

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/requests/:requestId/cancel',
  requirePermission('hr:leave.write', { type: 'leave_request', param: 'requestId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const requestId = c.req.param('requestId');
    const auth = getAuth(c);
    const now = systemClock.now();

    const res = await c.env.DB.prepare(
      "UPDATE leave_requests SET status = 'cancelled', updated_at = ? WHERE id = ? AND org_id = ? AND status = 'pending'",
    )
      .bind(now, requestId, orgId)
      .run();

    if (!res.meta.changes) return problem(c, 409, 'leave_request_not_pending');

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'leave.cancelled',
      target_type: 'leave_request',
      target_id: requestId,
    });

    return c.json({ id: requestId, status: 'cancelled', updated_at: now });
  },
);
