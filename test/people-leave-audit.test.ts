import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

const authzTest = env.AUTHZ as unknown as { testReset(): Promise<void> };

describe('People Directory, Onboarding, Leave & Audit', () => {
  const token = 'Bearer t:usr_admin:org_people:hr:console';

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

    await env.DB.prepare(
      'INSERT INTO leave_balances (id, org_id, person_id, policy_id, year, entitled_days, used_days) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind('lb_1', 'org_people', person.id, policy.id, 2026, 20, 0)
      .run();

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

    const verifyRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_people/audit/verify',
      { headers: { authorization: token } },
    );
    expect(verifyRes.status).toBe(200);
    const verify = (await verifyRes.json()) as { valid: boolean; count: number };
    expect(verify.valid).toBe(true);
    expect(verify.count).toBeGreaterThanOrEqual(6);
  });
});
