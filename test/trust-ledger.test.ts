import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  canAcknowledgeCovenant,
  canReadLedger,
  canReadNaseehah,
  canRecordAbout,
  ledgerCapacities,
} from '../src/domain/trust-ledger';

/**
 * WP-13: a person's trust ledger (covenants, check-ins, Naseehah reviews) is seen by the
 * person, their manager and people stewards, and only the person speaks for the person.
 */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testSetDown(v: boolean): Promise<void>;
  testOrgRole(role: string | null): Promise<void>;
  testDeny(action: string): Promise<void>;
};

const ORG = 'org_ledger';
const tok = (user: string) => `Bearer t:${user}:${ORG}:hr:console`;
const ADMIN = tok('usr_admin');
const AYSE = tok('usr_ayse');
const MANAGER = tok('usr_mehmet');
const COLLEAGUE = tok('usr_zeynep');

const call = (token: string, path: string, body?: unknown) =>
  exports.default.fetch(`https://hr.2earl.com/v1/orgs/${ORG}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function person(full_name: string, email: string, user_id: string, manager_id?: string) {
  const res = await call(ADMIN, '/people', {
    full_name,
    email,
    start_date: '2026-11-01',
    user_id,
    ...(manager_id ? { manager_id } : {}),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

/** Only the admin holds hr:people.write; everyone else is an ordinary member (hr:viewer). */
async function asViewer() {
  await login.testDeny('hr:people.write');
}

describe('trust ledger access', () => {
  let ayse: string;
  let covenant: string;
  let checkin: string;
  let review: string;

  beforeEach(async () => {
    await login.testReset();
    await env.DB.exec(
      'DELETE FROM naseehah_reviews; DELETE FROM shura_checkins; DELETE FROM amanah_covenants; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
    );
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ id: ORG, name: 'Ledger Org', slug: 'ledger-org' }),
    });
    const mehmet = await person('Mehmet Demir', 'mehmet@ledger.org', 'usr_mehmet');
    ayse = await person('Ayse Kaya', 'ayse@ledger.org', 'usr_ayse', mehmet);
    await person('Zeynep Ak', 'zeynep@ledger.org', 'usr_zeynep');

    covenant = (
      (await (
        await call(ADMIN, `/people/${ayse}/covenants`, {
          role_stewardship: 'Own the design system',
          working_norms: 'Async first, no calls after six',
          org_commitments: 'Mentorship every two weeks',
        })
      ).json()) as { id: string }
    ).id;
    checkin = (
      (await (
        await call(ADMIN, `/people/${ayse}/checkins`, {
          milestone: 'day_30',
          org_kept_promises: true,
        })
      ).json()) as { id: string }
    ).id;
    review = (
      (await (
        await call(ADMIN, `/people/${ayse}/naseehah`, {
          period: '2026-H2',
          quwwah_growth: 'Grew in leading reviews',
          amanah_stewardship: 'Kept every promise to the team',
        })
      ).json()) as { id: string }
    ).id;
  });

  it('keeps private counsel from a colleague who can read the directory', async () => {
    await asViewer();
    expect((await call(COLLEAGUE, '/people')).status).toBe(200);
    expect((await call(COLLEAGUE, `/people/${ayse}/covenants`)).status).toBe(403);
    expect((await call(COLLEAGUE, `/people/${ayse}/checkins`)).status).toBe(403);
    const reviews = (await (await call(COLLEAGUE, `/people/${ayse}/naseehah`)).json()) as {
      reviews: unknown[];
    };
    expect(reviews.reviews).toEqual([]);
    expect((await call(COLLEAGUE, `/people/${ayse}/export`)).status).toBe(403);
  });

  it('lets the manager see covenants and check-ins but not counsel someone else wrote', async () => {
    await asViewer();
    expect((await call(MANAGER, `/people/${ayse}/covenants`)).status).toBe(200);
    expect((await call(MANAGER, `/people/${ayse}/checkins`)).status).toBe(200);
    const reviews = (await (await call(MANAGER, `/people/${ayse}/naseehah`)).json()) as {
      reviews: unknown[];
    };
    expect(reviews.reviews).toEqual([]);
  });

  it('lets nobody but the person acknowledge or reflect as the person', async () => {
    await asViewer();
    for (const who of [COLLEAGUE, MANAGER]) {
      const ack = await call(who, `/people/${ayse}/covenants/${covenant}/acknowledge`, {
        party: 'person',
      });
      expect(ack.status).toBe(403);
      expect(await ack.json()).toEqual({ error: 'not_this_party' });
      const reflect = await call(who, `/people/${ayse}/naseehah/${review}/reflect`, {
        person_reflection: 'Words put in her mouth',
      });
      expect(reflect.status).toBe(403);
    }
    // A people steward can't either.
    await login.testReset();
    const byAdmin = await call(ADMIN, `/people/${ayse}/covenants/${covenant}/acknowledge`, {
      party: 'person',
    });
    expect(byAdmin.status).toBe(403);

    const row = await env.DB.prepare(
      'SELECT person_acknowledged_at FROM amanah_covenants WHERE id = ?',
    )
      .bind(covenant)
      .first<{ person_acknowledged_at: number | null }>();
    expect(row?.person_acknowledged_at).toBeNull();
  });

  it('lets the manager acknowledge for the organization, but not the person for themself', async () => {
    await asViewer();
    const byManager = await call(MANAGER, `/people/${ayse}/covenants/${covenant}/acknowledge`, {
      party: 'manager',
    });
    expect(byManager.status).toBe(200);
    const byColleague = await call(COLLEAGUE, `/people/${ayse}/covenants/${covenant}/acknowledge`, {
      party: 'manager',
    });
    expect(byColleague.status).toBe(403);
    const bySelf = await call(AYSE, `/people/${ayse}/covenants/${covenant}/acknowledge`, {
      party: 'manager',
    });
    expect(bySelf.status).toBe(403);
  });

  it('refuses a ledger entry someone records about themself', async () => {
    const own = (await (await call(ADMIN, '/me')).json()) as { error?: string };
    expect(own.error).toBe('no_person_record');
    const adminId = await person('Admin Person', 'admin@ledger.org', 'usr_admin');
    const res = await call(ADMIN, `/people/${adminId}/naseehah`, {
      period: '2026-H2',
      quwwah_growth: 'I am great at everything',
      amanah_stewardship: 'Trust me',
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'own_ledger' });
  });

  it('gives the person their own ledger and lets them answer in their own words', async () => {
    await asViewer();
    const mine = (await (await call(AYSE, '/me')).json()) as {
      person: { id: string };
      covenants: { id: string }[];
      checkins: { id: string }[];
      naseehah_reviews: { id: string }[];
    };
    expect(mine.person.id).toBe(ayse);
    expect(mine.covenants.map((r) => r.id)).toEqual([covenant]);
    expect(mine.checkins.map((r) => r.id)).toEqual([checkin]);
    expect(mine.naseehah_reviews.map((r) => r.id)).toEqual([review]);

    expect((await call(AYSE, `/me/covenants/${covenant}/acknowledge`, {})).status).toBe(200);
    expect(
      (await call(AYSE, `/me/naseehah/${review}/reflect`, { person_reflection: 'Fair and kind' }))
        .status,
    ).toBe(200);
    const answer = await call(AYSE, `/me/checkins/${checkin}/respond`, {
      org_kept_promises: false,
      note: 'The mentorship sessions did not happen yet',
    });
    expect(answer.status).toBe(200);

    const row = await env.DB.prepare(
      'SELECT org_kept_promises, person_org_kept_promises, person_responded_at FROM shura_checkins WHERE id = ?',
    )
      .bind(checkin)
      .first<{
        org_kept_promises: number;
        person_org_kept_promises: number;
        person_responded_at: number;
      }>();
    // Both sides are kept: the organization said yes, the person said not yet.
    expect(row?.org_kept_promises).toBe(1);
    expect(row?.person_org_kept_promises).toBe(0);
    expect(row?.person_responded_at).toBeGreaterThan(0);

    const exported = (await (await call(AYSE, '/me/export')).json()) as Record<string, unknown[]>;
    expect(exported.naseehah_reviews).toHaveLength(1);
    expect(exported.shura_checkins).toHaveLength(1);

    // No personal data in the audit trail.
    const audit = await env.DB.prepare(
      "SELECT detail_json FROM audit_logs WHERE org_id = ? AND (action LIKE 'shura.%' OR action LIKE 'naseehah.%')",
    )
      .bind(ORG)
      .all<{ detail_json: string }>();
    for (const r of audit.results) expect(r.detail_json).not.toMatch(/mentorship|Fair and kind/i);
  });

  it('does not reach anyone else’s record through /me', async () => {
    const res = await call(COLLEAGUE, `/me/covenants/${covenant}/acknowledge`, {});
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'covenant_not_found' });
  });

  it('refuses /me to someone login says is not a member, and fails closed', async () => {
    await login.testOrgRole(null);
    expect((await call(AYSE, '/me')).status).toBe(403);
    await login.testOrgRole('member');
    await login.testSetDown(true);
    // With login down the bearer token can't be checked either.
    expect((await call(AYSE, '/me')).status).toBe(503);
  });

  it('refuses /me to service accounts', async () => {
    const res = await call(`Bearer sa:usr_ayse:${ORG}:hr:console`, '/me');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'people_only' });
  });
});

describe('trust ledger rules', () => {
  const person = { userId: 'u_p', managerUserId: 'u_m' };
  const v = (subjectId: string, holdsPeopleWrite = false) => ({
    subjectId,
    isUser: true,
    holdsPeopleWrite,
  });

  it('decides each party', () => {
    const self = ledgerCapacities(v('u_p', true), person);
    const manager = ledgerCapacities(v('u_m'), person);
    const steward = ledgerCapacities(v('u_s', true), person);
    const other = ledgerCapacities(v('u_o'), person);

    expect([self, manager, steward, other].map(canReadLedger)).toEqual([true, true, true, false]);
    expect([self, manager, steward, other].map(canRecordAbout)).toEqual([false, true, true, true]);
    expect(canAcknowledgeCovenant(self, 'person')).toBe(true);
    expect(canAcknowledgeCovenant(steward, 'person')).toBe(false);
    expect(canAcknowledgeCovenant(self, 'manager')).toBe(false);
    expect(canAcknowledgeCovenant(manager, 'manager')).toBe(true);
    expect(canAcknowledgeCovenant(other, 'manager')).toBe(false);

    expect(canReadNaseehah(manager, v('u_m'), { author_id: 'u_s' })).toBe(false);
    expect(canReadNaseehah(manager, v('u_m'), { author_id: 'u_m' })).toBe(true);
    expect(canReadNaseehah(other, v('u_o'), { author_id: 'u_s' })).toBe(false);
  });

  it('never treats an unlinked record as anyone’s own', () => {
    const caps = ledgerCapacities(v('u_x'), { userId: null, managerUserId: null });
    expect(caps.self || caps.manager).toBe(false);
  });
});
