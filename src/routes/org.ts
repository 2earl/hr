import { Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit, listAuditLogs, verifyAuditChain } from '../audit';
import { requireAuth } from '../auth/oidc';
import { AuthzUnavailable, enrolOrgInLogin, requirePermission, requireStepUp } from '../authz';
import { newId } from '../crypto';
import {
  type ApprovedLeave,
  buildMonthlyPayrollSummary,
  type CompensationTerm,
  isValidMonth,
  monthBounds,
  toMajorUnits,
  validateCompensationInput,
} from '../domain/payroll';
import { DEFAULT_LEAVE_POLICIES, DEFAULT_TR_HIJRI_HOLIDAYS } from '../domain/holidays';
import { slugify } from '../domain/recruiting';
import type { OrgRecord } from '../domain/types';
import { type AppEnv, getAuth, problem, readJson } from '../http';

export const orgRoutes = new Hono<AppEnv>();

orgRoutes.use('/v1/orgs', requireAuth);
orgRoutes.use('/v1/orgs/:orgId/settings', requireAuth);
orgRoutes.use('/v1/orgs/:orgId/service-accounts*', requireAuth);
orgRoutes.use('/v1/orgs/:orgId/payroll*', requireAuth);
orgRoutes.use('/v1/orgs/:orgId/people/:personId/compensation', requireAuth);
orgRoutes.use('/v1/orgs/:orgId/audit*', requireAuth);
orgRoutes.use('/v1/orgs/:orgId/compliance/*', requireAuth);

/** Enrol/initialize a 2earl organization in HR */
orgRoutes.post('/v1/orgs', async (c) => {
  const auth = getAuth(c);
  const body = await readJson(c);
  if (!body) return problem(c, 400, 'invalid_json');

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const slug =
    typeof body.slug === 'string' && body.slug.trim() ? slugify(body.slug) : slugify(name);

  if (!/^org_[A-Za-z0-9_-]{1,60}$/.test(id)) return problem(c, 422, 'invalid_org_id');
  if (name.length < 2 || name.length > 120) return problem(c, 422, 'invalid_name');
  if (slug.length < 2) return problem(c, 422, 'invalid_slug');

  // Only a person sets an organization up, and a session for one organization only that one.
  if (auth.subject.type !== 'user') return problem(c, 403, 'forbidden');
  if (auth.orgId && auth.orgId !== id) return problem(c, 403, 'org_mismatch');

  // login says whether this person may have HR for this organization, and turns it on, before
  // anything is kept here: its owner or admin, or HR staff. Fail closed if login can't be asked.
  let enrolment: Awaited<ReturnType<typeof enrolOrgInLogin>>;
  try {
    enrolment = await enrolOrgInLogin(c.env, id, auth.subject.id);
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
      .bind(id, name, slug, now, now)
      .run();
  } catch {
    return problem(c, 409, 'org_already_exists');
  }

  // Eids and national holidays are in the calendar from day one, so leave never counts them.
  // So is an annual leave type, so people can ask for leave on day one.
  await c.env.DB.batch([
    ...DEFAULT_TR_HIJRI_HOLIDAYS.map((h) =>
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO org_holidays (id, org_id, date, name, kind, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(newId('hol'), id, h.date, h.name, h.kind, now),
    ),
    ...DEFAULT_LEAVE_POLICIES.map((p) =>
      c.env.DB.prepare(
        `INSERT INTO leave_policies (id, org_id, name, leave_type, annual_days, requires_approval, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
      ).bind(newId('lp'), id, p.name, p.leave_type, p.annual_days, now),
    ),
  ]);

  await appendAudit(c.env.DB, {
    org_id: id,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'org.enrolled',
    target_type: 'org',
    target_id: id,
    detail: { slug },
  });

  return c.json({ id, name, slug, status: 'active', created_at: now }, 201);
});

orgRoutes.patch(
  '/v1/orgs/:orgId/settings',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const existing = await c.env.DB.prepare('SELECT * FROM orgs WHERE id = ?')
      .bind(orgId)
      .first<OrgRecord>();
    if (!existing) return problem(c, 404, 'org_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const scimEnabled =
      typeof body.scim_enabled === 'boolean' ? (body.scim_enabled ? 1 : 0) : existing.scim_enabled;
    const ssoEnforced =
      typeof body.sso_enforced === 'boolean' ? (body.sso_enforced ? 1 : 0) : existing.sso_enforced;
    const retentionDays =
      typeof body.retention_days === 'number' &&
      Number.isInteger(body.retention_days) &&
      body.retention_days >= 30 &&
      body.retention_days <= 3650
        ? body.retention_days
        : existing.retention_days;
    const responseSlaDays =
      typeof body.response_sla_days === 'number' &&
      Number.isInteger(body.response_sla_days) &&
      body.response_sla_days >= 1 &&
      body.response_sla_days <= 30
        ? body.response_sla_days
        : existing.response_sla_days;
    const blindReviewDefault =
      typeof body.blind_review_default === 'boolean'
        ? body.blind_review_default
          ? 1
          : 0
        : existing.blind_review_default;
    const publishPromises =
      typeof body.publish_promises === 'boolean'
        ? body.publish_promises
          ? 1
          : 0
        : (existing.publish_promises ?? 0);

    const now = systemClock.now();
    await c.env.DB.prepare(
      `UPDATE orgs
     SET scim_enabled = ?, sso_enforced = ?, retention_days = ?, response_sla_days = ?,
         blind_review_default = ?, publish_promises = ?, updated_at = ?
     WHERE id = ?`,
    )
      .bind(
        scimEnabled,
        ssoEnforced,
        retentionDays,
        responseSlaDays,
        blindReviewDefault,
        publishPromises,
        now,
        orgId,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'org.settings_updated',
      target_type: 'org',
      target_id: orgId,
      detail: {
        scim_enabled: scimEnabled === 1,
        sso_enforced: ssoEnforced === 1,
        retention_days: retentionDays,
        response_sla_days: responseSlaDays,
        blind_review_default: blindReviewDefault === 1,
        publish_promises: publishPromises === 1,
      },
    });

    return c.json({
      id: orgId,
      scim_enabled: scimEnabled === 1,
      sso_enforced: ssoEnforced === 1,
      retention_days: retentionDays,
      response_sla_days: responseSlaDays,
      blind_review_default: blindReviewDefault === 1,
      updated_at: now,
    });
  },
);

orgRoutes.get('/v1/orgs/:orgId/audit', requirePermission('hr:audit.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const limit = Number(c.req.query('limit') ?? '100');
  const logs = await listAuditLogs(c.env.DB, orgId, Number.isFinite(limit) ? limit : 100);
  return c.json({ logs });
});

orgRoutes.get('/v1/orgs/:orgId/audit/verify', requirePermission('hr:audit.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const result = await verifyAuditChain(c.env.DB, orgId);
  return c.json(result);
});

/** GDPR/KVKK data retention purge for archived candidates */
orgRoutes.post(
  '/v1/orgs/:orgId/compliance/retention',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const org = await c.env.DB.prepare('SELECT retention_days FROM orgs WHERE id = ?')
      .bind(orgId)
      .first<{ retention_days: number }>();
    if (!org) return problem(c, 404, 'org_not_found');

    const now = systemClock.now();
    const cutoff = now - org.retention_days * 86400;
    const res = await c.env.DB.prepare(
      "DELETE FROM candidates WHERE org_id = ? AND stage = 'archived' AND updated_at < ?",
    )
      .bind(orgId, cutoff)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'compliance.retention_executed',
      target_type: 'org',
      target_id: orgId,
      detail: { purged_candidates: res.meta.changes },
    });

    return c.json({ ok: true, purged_candidates: res.meta.changes });
  },
);

interface SaActor {
  userId: string;
  aal2At: number | null;
}

interface ServiceAccountsBinding {
  list(q: {
    orgId: string;
    actor: SaActor;
  }): Promise<{ ok: true; accounts: unknown[]; scopes: string[] } | { ok: false; reason: string }>;
  create(q: {
    orgId: string;
    actor: SaActor;
    name: string;
    scopes: string[];
    credential: { type: 'secret' };
  }): Promise<
    { ok: true; account: { id: string }; secret: string | null } | { ok: false; reason: string }
  >;
  remove(q: {
    orgId: string;
    actor: SaActor;
    accountId: string;
  }): Promise<{ ok: true } | { ok: false; reason: string }>;
}

/** Manage HR API Service Accounts via login's ServiceAccounts (SA) Service Binding */
orgRoutes.get(
  '/v1/orgs/:orgId/service-accounts',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const sa = c.env.SA as unknown as ServiceAccountsBinding;
    try {
      const res = await sa.list({
        orgId,
        actor: { userId: auth.subject.id, aal2At: auth.aal2At },
      });
      if (!res.ok) return problem(c, 403, res.reason);
      return c.json({ accounts: res.accounts, scopes: res.scopes });
    } catch {
      return problem(c, 503, 'auth_unavailable');
    }
  },
);

orgRoutes.post(
  '/v1/orgs/:orgId/service-accounts',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const scopes = Array.isArray(body.scopes)
      ? body.scopes.filter((s): s is string => typeof s === 'string')
      : [];
    if (name.length < 2 || scopes.length === 0) return problem(c, 422, 'invalid_service_account');

    const sa = c.env.SA as unknown as ServiceAccountsBinding;
    try {
      const res = await sa.create({
        orgId,
        actor: { userId: auth.subject.id, aal2At: auth.aal2At },
        name,
        scopes,
        credential: { type: 'secret' },
      });
      if (!res.ok) return problem(c, 403, res.reason);

      await appendAudit(c.env.DB, {
        org_id: orgId,
        at: systemClock.now(),
        actor_type: auth.subject.type,
        actor_id: auth.subject.id,
        action: 'service_account.created',
        target_type: 'service_account',
        target_id: res.account.id,
        detail: { scopes_count: scopes.length },
      });

      return c.json({ account: res.account, secret: res.secret }, 201);
    } catch {
      return problem(c, 503, 'auth_unavailable');
    }
  },
);

orgRoutes.delete(
  '/v1/orgs/:orgId/service-accounts/:accountId',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const accountId = c.req.param('accountId');
    const auth = getAuth(c);
    const sa = c.env.SA as unknown as ServiceAccountsBinding;
    try {
      const res = await sa.remove({
        orgId,
        actor: { userId: auth.subject.id, aal2At: auth.aal2At },
        accountId,
      });
      if (!res.ok) return problem(c, 403, res.reason);

      await appendAudit(c.env.DB, {
        org_id: orgId,
        at: systemClock.now(),
        actor_type: auth.subject.type,
        actor_id: auth.subject.id,
        action: 'service_account.removed',
        target_type: 'service_account',
        target_id: accountId,
      });

      return c.json({ ok: true, id: accountId });
    } catch {
      return problem(c, 503, 'auth_unavailable');
    }
  },
);

/** Transparent Halal Compensation Terms & Monthly Payroll Summary */
orgRoutes.post(
  '/v1/orgs/:orgId/people/:personId/compensation',
  requirePermission('hr:org.admin', { type: 'person', param: 'personId' }),
  requireStepUp(),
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
    const parsed = validateCompensationInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('comp');
    const d = parsed.data;

    await c.env.DB.prepare(
      `INSERT INTO compensation_terms
         (id, org_id, person_id, currency, monthly_amount_minor, payment_day, effective_from, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        personId,
        d.currency,
        d.monthly_amount_minor,
        d.payment_day,
        d.effective_from,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'payroll.compensation_set',
      target_type: 'person',
      target_id: personId,
      detail: {
        currency: d.currency,
        payment_day: d.payment_day,
        effective_from: d.effective_from,
      },
    });

    return c.json(
      {
        id,
        person_id: personId,
        ...d,
        monthly_amount: toMajorUnits(d.monthly_amount_minor),
        created_at: now,
      },
      201,
    );
  },
);

/** The month's payroll summary for an organization (WP-11, WP-14). */
export async function loadPayrollSummary(db: D1Database, orgId: string, month: string) {
  const bounds = monthBounds(month);
  const [peopleRes, termsRes, leavesRes, holidaysRes, unusedRes] = await db.batch([
    db
      .prepare(
        `SELECT id, full_name, employment_type, start_date, end_date FROM people
         WHERE org_id = ? AND (status != 'terminated' OR end_date >= ?) ORDER BY full_name ASC`,
      )
      .bind(orgId, bounds.first),
    db
      .prepare(
        `SELECT person_id, currency, monthly_amount_minor, payment_day, effective_from
         FROM compensation_terms WHERE org_id = ? AND effective_from <= ?`,
      )
      .bind(orgId, bounds.last),
    db
      .prepare(
        `SELECT lr.person_id, lp.leave_type, lr.start_date, lr.end_date, lr.days
         FROM leave_requests lr
         JOIN leave_policies lp ON lp.id = lr.policy_id AND lp.org_id = lr.org_id
         WHERE lr.org_id = ? AND lr.status = 'approved'
           AND lr.start_date <= ? AND lr.end_date >= ?`,
      )
      .bind(orgId, bounds.last, bounds.first),
    db
      .prepare('SELECT date FROM org_holidays WHERE org_id = ? AND date >= ? AND date <= ?')
      .bind(orgId, bounds.first, bounds.last),
    // Unused annual leave of those whose last day falls in this month (İş Kanunu md. 59).
    db
      .prepare(
        `SELECT lb.person_id, SUM(MAX(lb.entitled_days - lb.used_days, 0)) AS days
         FROM leave_balances lb
         JOIN leave_policies lp ON lp.id = lb.policy_id AND lp.org_id = lb.org_id
         JOIN people p ON p.id = lb.person_id AND p.org_id = lb.org_id
         WHERE lb.org_id = ? AND lp.leave_type = 'annual' AND p.end_date >= ? AND p.end_date <= ?
           AND lb.year = CAST(substr(p.end_date, 1, 4) AS INTEGER)
         GROUP BY lb.person_id`,
      )
      .bind(orgId, bounds.first, bounds.last),
  ]);

  return buildMonthlyPayrollSummary({
    month,
    people: (peopleRes?.results ?? []) as {
      id: string;
      full_name: string;
      employment_type: string;
      start_date: string;
      end_date: string | null;
    }[],
    terms: (termsRes?.results ?? []) as CompensationTerm[],
    approvedLeaves: (leavesRes?.results ?? []) as ApprovedLeave[],
    holidayDates: new Set(((holidaysRes?.results ?? []) as { date: string }[]).map((h) => h.date)),
    unusedAnnualLeave: new Map(
      ((unusedRes?.results ?? []) as { person_id: string; days: number }[]).map((u) => [
        u.person_id,
        u.days,
      ]),
    ),
  });
}

const currentMonth = () => new Date(systemClock.now() * 1000).toISOString().slice(0, 7);

orgRoutes.get(
  '/v1/orgs/:orgId/payroll/summary',
  requirePermission('hr:org.admin'),
  requireStepUp({ serviceAccounts: true }),
  async (c) => {
    const month = c.req.query('month') ?? currentMonth();
    if (!isValidMonth(month)) return problem(c, 422, 'invalid_month');
    return c.json(await loadPayrollSummary(c.env.DB, c.req.param('orgId'), month));
  },
);

/** A cell for a spreadsheet: quoted, and never read as a formula (CSV injection). */
function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** The month's payroll summary as CSV, for the accountant (amounts in major units). */
orgRoutes.get(
  '/v1/orgs/:orgId/payroll/summary.csv',
  requirePermission('hr:org.admin'),
  requireStepUp({ serviceAccounts: true }),
  async (c) => {
    const month = c.req.query('month') ?? currentMonth();
    if (!isValidMonth(month)) return problem(c, 422, 'invalid_month');
    const summary = await loadPayrollSummary(c.env.DB, c.req.param('orgId'), month);
    const header = [
      'month',
      'person_id',
      'full_name',
      'employment_type',
      'currency',
      'base_amount',
      'paid_leave_days',
      'unpaid_leave_days',
      'payable_days',
      'leave_payout_days',
      'net_payable',
      'payment_day',
    ];
    const lines = [header.map(csvCell).join(',')];
    for (const e of summary.entries) {
      lines.push(
        [
          month,
          e.person_id,
          e.full_name,
          e.employment_type,
          e.currency,
          (e.base_amount_minor / 100).toFixed(2),
          e.paid_leave_days,
          e.unpaid_leave_days,
          e.payable_days,
          e.leave_payout_days,
          (e.net_payable_minor / 100).toFixed(2),
          e.payment_day,
        ]
          .map(csvCell)
          .join(','),
      );
    }
    return c.body(`\uFEFF${lines.join('\r\n')}\r\n`, 200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="payroll-${month}.csv"`,
      'cache-control': 'no-store',
    });
  },
);

orgRoutes.use('/v1/orgs/:orgId/export', requireAuth);

/**
 * Everything the organization keeps in HR, machine-readable (no lock-in; HARD_LIMITS §1.6):
 * people, hiring, leave, the trust ledger, pay, settings and the audit log. Secrets (session and
 * link hashes) are left out. Admins, after a strong sign-in.
 */
orgRoutes.get(
  '/v1/orgs/:orgId/export',
  requirePermission('hr:org.admin'),
  requireStepUp({ serviceAccounts: true }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const q = (sql: string) => c.env.DB.prepare(sql).bind(orgId);
    const tables = [
      ['organization', 'SELECT * FROM orgs WHERE id = ?'],
      ['people', 'SELECT * FROM people WHERE org_id = ?'],
      ['onboarding_tasks', 'SELECT * FROM onboarding_tasks WHERE org_id = ?'],
      ['jobs', 'SELECT * FROM jobs WHERE org_id = ?'],
      [
        'candidates',
        `SELECT id, org_id, job_id, full_name, email, phone, linkedin_url, portfolio_url, meet_first_note,
                answers_json, stage, source, consent_at, sla_due_at, last_responded_at, closure_reason,
                created_at, updated_at
         FROM candidates WHERE org_id = ?`,
      ],
      ['candidate_messages', 'SELECT * FROM candidate_messages WHERE org_id = ?'],
      ['candidate_feedback', 'SELECT * FROM candidate_feedback WHERE org_id = ?'],
      ['firasah_touchpoints', 'SELECT * FROM firasah_touchpoints WHERE org_id = ?'],
      ['leave_policies', 'SELECT * FROM leave_policies WHERE org_id = ?'],
      ['leave_balances', 'SELECT * FROM leave_balances WHERE org_id = ?'],
      ['leave_requests', 'SELECT * FROM leave_requests WHERE org_id = ?'],
      ['holidays', 'SELECT * FROM org_holidays WHERE org_id = ?'],
      ['covenants', 'SELECT * FROM amanah_covenants WHERE org_id = ?'],
      ['checkins', 'SELECT * FROM shura_checkins WHERE org_id = ?'],
      ['naseehah_reviews', 'SELECT * FROM naseehah_reviews WHERE org_id = ?'],
      ['compensation_terms', 'SELECT * FROM compensation_terms WHERE org_id = ?'],
      [
        'offers',
        `SELECT id, candidate_id, job_title, employment_type, start_date, currency, monthly_amount_minor,
                payment_day, promises, status, expires_on, person_id, created_by, sent_at, responded_at,
                decline_note, updated_at
         FROM offers WHERE org_id = ?`,
      ],
      ['candidate_interviewers', 'SELECT * FROM candidate_interviewers WHERE org_id = ?'],
      ['ai_usage', 'SELECT * FROM ai_usage WHERE org_id = ?'],
      ['audit_log', 'SELECT * FROM audit_logs WHERE org_id = ? ORDER BY seq'],
    ] as const;
    const results = await c.env.DB.batch(tables.map(([, sql]) => q(sql)));
    const now = systemClock.now();
    const data: Record<string, unknown> = {
      format: '2earl-hr-export/1',
      exported_at: new Date(now * 1000).toISOString(),
    };
    tables.forEach(([name], i) => {
      data[name] = results[i]?.results ?? [];
    });
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'org.exported',
      target_type: 'org',
      target_id: orgId,
    });
    return c.body(JSON.stringify(data, null, 1), 200, {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="hr-export-${new Date(now * 1000).toISOString().slice(0, 10)}.json"`,
      'cache-control': 'no-store',
    });
  },
);
