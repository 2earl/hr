import { type Context, Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { holds, requirePermission } from '../authz';
import { newId } from '../crypto';
import {
  countWorkingLeaveDays,
  DEFAULT_TR_HIJRI_HOLIDAYS,
  validateHolidayInput,
} from '../domain/holidays';
import {
  computeRemainingLeaveDays,
  LEAVE_TYPES,
  validateLeaveRequestInput,
} from '../domain/people';
import type { LeaveType } from '../domain/types';
import { dateText } from '../console/forms';
import { type AppEnv, getAuth, problem, readJson } from '../http';
import { type Lang, mailText } from '../i18n';
import { readAccountLocale } from '../lang';
import { sendMail } from '../mail';

/** The language of a person's account at login, Turkish when unknown. */
async function recipientLang(env: Env, userId: string | null): Promise<Lang> {
  if (!userId) return 'tr';
  return (await readAccountLocale(env.AUTH_SERVER, userId)) ?? 'tr';
}

export const leaveRoutes = new Hono<AppEnv>();

leaveRoutes.use('/v1/orgs/:orgId/leave/*', requireAuth);

/**
 * Who may see everyone's leave (reasons and types are personal, sick leave is health data):
 * approvers. Everyone else sees their own. Throws `AuthzUnavailable` when login can't be asked.
 */
async function seesAllLeave(c: Context<AppEnv>, orgId: string): Promise<boolean> {
  return holds(c.env, getAuth(c), orgId, 'hr:leave.approve');
}

/** The person record linked to the caller in this organization, if any. */
async function ownPersonId(c: Context<AppEnv>, orgId: string): Promise<string | null> {
  const auth = getAuth(c);
  if (auth.subject.type !== 'user') return null;
  const row = await c.env.DB.prepare('SELECT id FROM people WHERE org_id = ? AND user_id = ?')
    .bind(orgId, auth.subject.id)
    .first<{ id: string }>();
  return row?.id ?? null;
}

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

  let all: boolean;
  try {
    all = await seesAllLeave(c, orgId);
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }
  const own = all ? null : await ownPersonId(c, orgId);
  if (!all && (!own || (personId && personId !== own))) {
    if (personId) return problem(c, 403, 'not_your_leave');
    return c.json({ balances: [] });
  }
  const who = all ? personId : own;
  const stmt = who
    ? c.env.DB.prepare(
        'SELECT * FROM leave_balances WHERE org_id = ? AND person_id = ? AND year = ?',
      ).bind(orgId, who, year)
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
  let all: boolean;
  try {
    all = await seesAllLeave(c, orgId);
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }
  if (all) {
    const rows = await c.env.DB.prepare(
      'SELECT * FROM leave_requests WHERE org_id = ? ORDER BY created_at DESC LIMIT 500',
    )
      .bind(orgId)
      .all();
    return c.json({ requests: rows.results });
  }
  const own = await ownPersonId(c, orgId);
  if (!own) return c.json({ requests: [] });
  const rows = await c.env.DB.prepare(
    'SELECT * FROM leave_requests WHERE org_id = ? AND person_id = ? ORDER BY created_at DESC',
  )
    .bind(orgId, own)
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

    let computedDays = body.days;
    if (
      computedDays === undefined &&
      typeof body.start_date === 'string' &&
      typeof body.end_date === 'string'
    ) {
      const hols = await c.env.DB.prepare(
        'SELECT date FROM org_holidays WHERE org_id = ? AND date >= ? AND date <= ?',
      )
        .bind(orgId, body.start_date, body.end_date)
        .all<{ date: string }>();
      const holSet = new Set(hols.results.map((h) => h.date));
      computedDays = countWorkingLeaveDays(body.start_date, body.end_date, holSet);
    }

    const parsed = validateLeaveRequestInput({ ...body, days: computedDays });
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const d = parsed.data;
    // `hr:leave.write` lets a person ask for their own leave. Filing it for someone else is a
    // steward's act (`hr:leave.approve`).
    const target = await c.env.DB.prepare('SELECT user_id FROM people WHERE id = ? AND org_id = ?')
      .bind(d.person_id, orgId)
      .first<{ user_id: string | null }>();
    if (!target) return problem(c, 404, 'person_not_found');
    const policy = await c.env.DB.prepare(
      'SELECT id FROM leave_policies WHERE id = ? AND org_id = ?',
    )
      .bind(d.policy_id, orgId)
      .first<{ id: string }>();
    if (!policy) return problem(c, 404, 'policy_not_found');
    const forSelf = auth.subject.type === 'user' && target.user_id === auth.subject.id;
    if (!forSelf) {
      try {
        if (!(await holds(c.env, auth, orgId, 'hr:leave.approve'))) {
          return problem(c, 403, 'not_your_leave');
        }
      } catch {
        return problem(c, 503, 'auth_unavailable');
      }
    }
    const isCompassionate = body.compassionate === true ? 1 : 0;
    const now = systemClock.now();
    const id = newId('lr');

    await c.env.DB.prepare(
      `INSERT INTO leave_requests
         (id, org_id, person_id, policy_id, start_date, end_date, days, status, reason, is_compassionate, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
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
        isCompassionate,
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
      detail: { person_id: d.person_id, days: d.days, compassionate: isCompassionate === 1 },
    });

    // The person who decides hears of it: their manager, by email.
    const people = await c.env.DB.prepare(
      `SELECT p.full_name, m.email AS manager_email, m.user_id AS manager_user_id, o.name AS org_name
       FROM people p
       JOIN orgs o ON o.id = p.org_id
       LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id AND m.status != 'terminated'
       WHERE p.id = ? AND p.org_id = ?`,
    )
      .bind(d.person_id, orgId)
      .first<{
        full_name: string;
        manager_email: string | null;
        manager_user_id: string | null;
        org_name: string;
      }>();
    if (people?.manager_email) {
      const lang = await recipientLang(c.env, people.manager_user_id);
      const mt = mailText(lang);
      await sendMail(c.env, {
        to: people.manager_email,
        fromName: people.org_name,
        subject: mt.leaveRequestedSubject(people.full_name),
        paragraphs: mt.leaveRequestedBody(
          people.full_name,
          dateText(lang, d.start_date),
          dateText(lang, d.end_date),
        ),
        action: { label: mt.open, url: `${c.env.ORIGIN}/app?tab=leave` },
        footer: mt.footer(people.org_name),
      });
    }

    return c.json(
      {
        id,
        days: d.days,
        is_compassionate: isCompassionate === 1,
        status: 'pending',
        created_at: now,
      },
      201,
    );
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
    // No one decides their own leave. A person's leave is decided by their manager or by a people
    // steward (`hr:people.write`), not by every holder of `hr:leave.approve`.
    const own = await c.env.DB.prepare(
      `SELECT p.user_id, m.user_id AS manager_user_id
       FROM people p LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
       WHERE p.id = ? AND p.org_id = ?`,
    )
      .bind(reqRow.person_id, orgId)
      .first<{ user_id: string | null; manager_user_id: string | null }>();
    if (auth.subject.type === 'user' && own?.user_id === auth.subject.id) {
      return problem(c, 403, 'own_leave');
    }
    const isManager = auth.subject.type === 'user' && own?.manager_user_id === auth.subject.id;
    if (!isManager) {
      try {
        if (!(await holds(c.env, auth, orgId, 'hr:people.write'))) {
          return problem(c, 403, 'not_their_manager');
        }
      } catch {
        return problem(c, 503, 'auth_unavailable');
      }
    }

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

    // The person hears the decision.
    const person = await c.env.DB.prepare(
      `SELECT p.email, p.user_id, lr.start_date, lr.end_date, o.name AS org_name
       FROM leave_requests lr
       JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
       JOIN orgs o ON o.id = lr.org_id
       WHERE lr.id = ? AND lr.org_id = ?`,
    )
      .bind(requestId, orgId)
      .first<{
        email: string;
        user_id: string | null;
        start_date: string;
        end_date: string;
        org_name: string;
      }>();
    if (person) {
      const lang = await recipientLang(c.env, person.user_id);
      const mt = mailText(lang);
      const approved = decision === 'approved';
      await sendMail(c.env, {
        to: person.email,
        fromName: person.org_name,
        subject: mt.leaveDecidedSubject(approved),
        paragraphs: mt.leaveDecidedBody(
          approved,
          dateText(lang, person.start_date),
          dateText(lang, person.end_date),
        ),
        action: { label: mt.open, url: `${c.env.ORIGIN}/app?tab=me` },
        footer: mt.footer(person.org_name),
      });
    }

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

    // Both must be this organization's: the balance key (person, policy, year) has no org_id,
    // so a foreign ID would otherwise overwrite another organization's balance.
    const [person, policy] = await c.env.DB.batch([
      c.env.DB.prepare('SELECT id FROM people WHERE id = ? AND org_id = ?').bind(personId, orgId),
      c.env.DB.prepare('SELECT id FROM leave_policies WHERE id = ? AND org_id = ?').bind(
        policyId,
        orgId,
      ),
    ]);
    if (!person?.results.length) return problem(c, 404, 'person_not_found');
    if (!policy?.results.length) return problem(c, 404, 'policy_not_found');

    const id = newId('lb');
    await c.env.DB.prepare(
      `INSERT INTO leave_balances (id, org_id, person_id, policy_id, year, entitled_days, used_days)
       VALUES (?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(person_id, policy_id, year) DO UPDATE SET entitled_days = excluded.entitled_days
       WHERE leave_balances.org_id = excluded.org_id`,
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

    const owner = await c.env.DB.prepare(
      `SELECT p.user_id FROM leave_requests lr JOIN people p ON p.id = lr.person_id AND p.org_id = lr.org_id
       WHERE lr.id = ? AND lr.org_id = ?`,
    )
      .bind(requestId, orgId)
      .first<{ user_id: string | null }>();
    if (!owner) return problem(c, 404, 'leave_request_not_found');
    if (!(auth.subject.type === 'user' && owner.user_id === auth.subject.id)) {
      try {
        if (!(await holds(c.env, auth, orgId, 'hr:leave.approve'))) {
          return problem(c, 403, 'not_your_leave');
        }
      } catch {
        return problem(c, 503, 'auth_unavailable');
      }
    }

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

/** Org Hijri / National / Company Holiday Calendars */
leaveRoutes.get('/v1/orgs/:orgId/leave/holidays', requirePermission('hr:leave.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const rows = await c.env.DB.prepare(
    'SELECT * FROM org_holidays WHERE org_id = ? ORDER BY date ASC',
  )
    .bind(orgId)
    .all();
  return c.json({ holidays: rows.results });
});

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/holidays',
  requirePermission('hr:leave.approve'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const parsed = validateHolidayInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('hol');
    const d = parsed.data;

    await c.env.DB.prepare(
      `INSERT INTO org_holidays (id, org_id, date, name, kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(org_id, date) DO UPDATE SET name = excluded.name, kind = excluded.kind`,
    )
      .bind(id, orgId, d.date, d.name, d.kind, now)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'leave.holiday_set',
      target_type: 'org',
      target_id: orgId,
      detail: { date: d.date, kind: d.kind },
    });

    return c.json({ id, date: d.date, name: d.name, kind: d.kind }, 201);
  },
);

leaveRoutes.post(
  '/v1/orgs/:orgId/leave/holidays/seed-tr',
  requirePermission('hr:leave.approve'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const now = systemClock.now();

    await c.env.DB.batch(
      DEFAULT_TR_HIJRI_HOLIDAYS.map((h) =>
        c.env.DB.prepare(
          `INSERT INTO org_holidays (id, org_id, date, name, kind, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(org_id, date) DO NOTHING`,
        ).bind(newId('hol'), orgId, h.date, h.name, h.kind, now),
      ),
    );

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'leave.holidays_seeded',
      target_type: 'org',
      target_id: orgId,
      detail: { count: DEFAULT_TR_HIJRI_HOLIDAYS.length },
    });

    return c.json({ ok: true, seeded: DEFAULT_TR_HIJRI_HOLIDAYS.length }, 201);
  },
);
