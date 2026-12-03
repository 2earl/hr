import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Setting an organization up in HR (`POST /v1/orgs`): login decides who may, and turns HR on,
 * before HR keeps anything (login DESIGN §4.38, §4.40).
 */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testSetDown(v: boolean): Promise<void>;
  testOrgRole(role: string | null): Promise<void>;
  testHrStaff(v: boolean): Promise<void>;
  testSelfEnrol(answer: unknown): Promise<void>;
  testEnrolCalls(): Promise<{ via: string; orgId: string; by: string; service?: string }[]>;
};

const setUp = (token: string, id: string, name = 'Acme Bank') =>
  exports.default.fetch('https://hr.2earl.com/v1/orgs', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ id, name }),
  });

const kept = async (id: string) =>
  (
    await env.DB.prepare('SELECT COUNT(*) AS n FROM orgs WHERE id = ?')
      .bind(id)
      .first<{ n: number }>()
  )?.n ?? 0;

describe('setting an organization up in HR', () => {
  beforeEach(async () => {
    await login.testReset();
    await env.DB.exec('DELETE FROM orgs; DELETE FROM audit_logs;');
  });

  it('lets the organization’s owner or admin, and turns HR on in login as the customer', async () => {
    const res = await setUp('t:usr_owner:org_acme:hr:console', 'org_acme');
    expect(res.status).toBe(201);
    expect(await kept('org_acme')).toBe(1);
    expect(await login.testEnrolCalls()).toEqual([
      { via: 'self_service', orgId: 'org_acme', by: 'usr_owner', service: 'hr' },
    ]);
  });

  it('refuses someone who is not its owner or admin, and keeps nothing', async () => {
    // A member, and a stranger who only knows the organization's ID.
    for (const role of ['member', null]) {
      await login.testOrgRole(role);
      const res = await setUp('t:usr_x::hr:console', 'org_victim', 'Victim Bank');
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'not_org_admin' });
    }
    expect(await kept('org_victim')).toBe(0);
    expect(await login.testEnrolCalls()).toEqual([]);
  });

  it('refuses a session for one organization setting up another', async () => {
    const res = await setUp('t:usr_owner:org_acme:hr:console', 'org_other');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'org_mismatch' });
    expect(await kept('org_other')).toBe(0);
  });

  it('lets HR staff set up an organization they don’t belong to, through login’s staff path', async () => {
    await login.testOrgRole(null);
    await login.testHrStaff(true);
    const res = await setUp('t:usr_staff::hr:console', 'org_client');
    expect(res.status).toBe(201);
    expect(await login.testEnrolCalls()).toEqual([
      { via: 'staff', orgId: 'org_client', by: 'usr_staff' },
    ]);
  });

  it('keeps nothing when login won’t have HR there, has it suspended, or can’t be asked', async () => {
    // 2earl removed HR from this organization, or it is an app's team.
    await login.testSelfEnrol({ ok: false, reason: 'not_customer', removed: true });
    const removed = await setUp('t:usr_owner:org_acme:hr:console', 'org_acme');
    expect(removed.status).toBe(409);
    expect(await removed.json()).toEqual({ error: 'org_not_customer' });

    await login.testSelfEnrol({ ok: true, status: 'suspended', enrolled: false });
    const suspended = await setUp('t:usr_owner:org_acme:hr:console', 'org_acme');
    expect(suspended.status).toBe(409);
    expect(await suspended.json()).toEqual({ error: 'hr_suspended' });

    await login.testSelfEnrol({ ok: true, status: 'active', enrolled: true });
    await login.testSetDown(true);
    const down = await setUp('t:usr_owner:org_acme:hr:console', 'org_acme');
    expect(down.status).toBe(503);
    await login.testSetDown(false);

    expect(await kept('org_acme')).toBe(0);
  });
});
