import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

const authzTest = env.AUTHZ as unknown as { testReset(): Promise<void> };

describe('People Directory, Onboarding, Leave & Audit', () => {
  const token = 'Bearer t:usr_admin:org_people:hr:console';
  const ayseToken = 'Bearer t:usr_ayse:org_people:hr:console';

  beforeEach(async () => {
    await authzTest.testReset();
    await env.DB.exec(
      'DELETE FROM leave_requests; DELETE FROM leave_balances; DELETE FROM leave_policies; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
    );
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: token, 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'org_people', name: 'People Org', slug: 'people-org' }),
    });
  });

  it('creates person with onboarding tasks, syncs SCIM groups, manages leave, and verifies audit chain', async () => {
    const personRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/people',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          full_name: 'Ayse Kaya',
          email: 'ayse@people.org',
          title: 'Product Designer',
          department: 'Design',
          employment_type: 'full_time',
          start_date: '2026-12-01',
          user_id: 'usr_ayse',
        }),
      },
    );
    expect(personRes.status).toBe(201);
    const person = (await personRes.json()) as { id: string; onboarding_tasks: number };
    expect(person.onboarding_tasks).toBeGreaterThan(0);

    const tasksRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/onboarding`,
      { headers: { authorization: token } },
    );
    const { tasks } = (await tasksRes.json()) as { tasks: { id: string }[] };
    const completeRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/onboarding/${tasks[0]!.id}/complete`,
      { method: 'POST', headers: { authorization: token } },
    );
    expect(completeRes.status).toBe(200);

    const scimRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/scim/sync',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          members: [{ user_id: 'usr_ayse', groups: ['design-team', 'all-hands'] }],
        }),
      },
    );
    expect(scimRes.status).toBe(200);
    expect(await scimRes.json()).toEqual({ ok: true, updated: 1 });

    const policyRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/leave/policies',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Annual Leave', leave_type: 'annual', annual_days: 20 }),
      },
    );
    expect(policyRes.status).toBe(201);
    const policy = (await policyRes.json()) as { id: string };

    const setBalRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/leave/balances',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          person_id: person.id,
          policy_id: policy.id,
          year: 2026,
          entitled_days: 20,
        }),
      },
    );
    expect(setBalRes.status).toBe(201);

    const reqRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/leave/requests',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          person_id: person.id,
          policy_id: policy.id,
          start_date: '2026-12-10',
          end_date: '2026-12-12',
          days: 3,
          reason: 'Winter break',
        }),
      },
    );
    expect(reqRes.status).toBe(201);
    const leaveReq = (await reqRes.json()) as { id: string };

    const decideRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/leave/requests/${leaveReq.id}/decision`,
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approved' }),
      },
    );
    expect(decideRes.status).toBe(200);

    const balRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/leave/balances?person_id=${person.id}&year=2026`,
      { headers: { authorization: token } },
    );
    const { balances } = (await balRes.json()) as {
      balances: { remaining_days: number }[];
    };
    expect(balances[0]?.remaining_days).toBe(17);

    // Request and cancel a second leave request
    const req2Res = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/leave/requests',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          person_id: person.id,
          policy_id: policy.id,
          start_date: '2026-12-20',
          end_date: '2026-12-21',
          days: 2,
          reason: 'Errand',
        }),
      },
    );
    const req2 = (await req2Res.json()) as { id: string };
    const cancelRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/leave/requests/${req2.id}/cancel`,
      { method: 'POST', headers: { authorization: token } },
    );
    expect(cancelRes.status).toBe(200);

    // Person GDPR/KVKK data export
    const exportRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/export`,
      { headers: { authorization: token } },
    );
    expect(exportRes.status).toBe(200);
    const exported = (await exportRes.json()) as {
      onboarding_tasks: unknown[];
      leave_requests: unknown[];
    };
    expect(exported.onboarding_tasks.length).toBeGreaterThan(0);
    expect(exported.leave_requests.length).toBe(2);

    // WP-07: Amanah Covenant + mutual acknowledgement + 30-day Shura check-in
    const covRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/covenants`,
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          role_stewardship: 'Steward product design systems with clarity and user dignity.',
          working_norms: 'Async-first communication, no meetings during prayer/focus blocks.',
          org_commitments: 'Timely salary, clear feedback, and ergonomic tooling budget.',
        }),
      },
    );
    expect(covRes.status).toBe(201);
    const cov = (await covRes.json()) as { id: string };

    const ackMgr = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/covenants/${cov.id}/acknowledge`,
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({ party: 'manager' }),
      },
    );
    expect(ackMgr.status).toBe(200);

    // Only Ayse acknowledges as Ayse (WP-13), from her own record.
    const ackPerson = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/me/covenants/${cov.id}/acknowledge`,
      {
        method: 'POST',
        headers: { authorization: ayseToken, 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(ackPerson.status).toBe(200);

    const chkRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/checkins`,
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          milestone: 'day_30',
          org_kept_promises: true,
          person_stewardship_note: 'Delivered design tokens smoothly.',
          blockers_removed_note: 'Cleared access to design repo.',
          naseehah_note: 'Keep sharing early drafts with the team.',
        }),
      },
    );
    expect(chkRes.status).toBe(201);

    // WP-08: Seed TR & Hijri Eid holidays and auto-calculate leave days excluding Eid & weekends
    const seedRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/leave/holidays/seed-tr',
      { method: 'POST', headers: { authorization: token } },
    );
    expect(seedRes.status).toBe(201);

    const eidLeaveRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/leave/requests',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          person_id: person.id,
          policy_id: policy.id,
          start_date: '2026-03-19',
          end_date: '2026-03-23',
          reason: 'Family visit around Ramazan Bayrami',
          compassionate: true,
        }),
      },
    );
    expect(eidLeaveRes.status).toBe(201);
    const eidLeave = (await eidLeaveRes.json()) as { days: number; is_compassionate: boolean };
    expect(eidLeave.days).toBe(2);
    expect(eidLeave.is_compassionate).toBe(true);

    // WP-10: Naseehah growth & sincere counsel review + person reflection
    const nasRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/naseehah`,
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          period: '2026-H2',
          quwwah_growth: 'Deepened accessibility and design system craft.',
          amanah_stewardship: 'Mentored new teammates patiently and kept every commitment.',
          support_needed: 'More dedicated focus days for research.',
        }),
      },
    );
    expect(nasRes.status).toBe(201);
    const nas = (await nasRes.json()) as { id: string };

    const reflectRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/me/naseehah/${nas.id}/reflect`,
      {
        method: 'POST',
        headers: { authorization: ayseToken, 'content-type': 'application/json' },
        body: JSON.stringify({
          person_reflection: 'Grateful for the sincere counsel; excited for Q1 research.',
        }),
      },
    );
    expect(reflectRes.status).toBe(200);

    // WP-11: Compensation terms & monthly halal payroll summary
    const compRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_people/people/${person.id}/compensation`,
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({
          currency: 'TRY',
          monthly_amount: 90000,
          payment_day: 1,
          effective_from: '2026-12-01',
        }),
      },
    );
    expect(compRes.status).toBe(201);

    const payrollRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/payroll/summary?month=2026-12',
      { headers: { authorization: token } },
    );
    expect(payrollRes.status).toBe(200);
    const payroll = (await payrollRes.json()) as {
      entries: {
        person_id: string;
        paid_leave_days: number;
        net_payable: number;
        riba_or_late_fee: number;
      }[];
      totals_by_currency: Record<string, number>;
    };
    expect(payroll.entries).toHaveLength(1);
    expect(payroll.entries[0]?.paid_leave_days).toBe(3);
    expect(payroll.entries[0]?.net_payable).toBe(90000);
    expect(payroll.entries[0]?.riba_or_late_fee).toBe(0);
    expect(payroll.totals_by_currency['TRY']).toBe(90000);

    const verifyRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/audit/verify',
      { headers: { authorization: token } },
    );
    expect(verifyRes.status).toBe(200);
    const verify = (await verifyRes.json()) as { valid: boolean; count: number };
    expect(verify.valid).toBe(true);
    expect(verify.count).toBeGreaterThanOrEqual(17);
  });
});
