import { env, exports } from 'cloudflare:workers';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { appendAudit, verifyAuditChain } from '../src/audit';
import { sessionKey } from '../src/session';
import { consoleCookie } from './helpers';

/** Security review 2026-12-05: one test per finding. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
};
const authServer = env.AUTH_SERVER as unknown as { testSetJwks(j: unknown): Promise<void> };

const ORG = 'org_sec';
const OTHER = 'org_other';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const OTHER_ADMIN = `Bearer t:usr_other:${OTHER}:hr:console`;
const call = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const json = async <T>(res: Response) => (await res.json()) as T;

async function person(token: string, org: string, body: Record<string, unknown>) {
  return (
    await json<{ id: string }>(
      await call(token, `/v1/orgs/${org}/people`, { start_date: '2026-01-01', ...body }),
    )
  ).id;
}
const policyOf = async (org: string) =>
  (await env.DB.prepare('SELECT id FROM leave_policies WHERE org_id = ?')
    .bind(org)
    .first<{ id: string }>())!.id;

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM candidate_messages; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM leave_requests; DELETE FROM leave_balances; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs; DELETE FROM rate_limits;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Güvenlik A.Ş.', slug: 'guvenlik' });
  await call(OTHER_ADMIN, '/v1/orgs', { id: OTHER, name: 'Başka A.Ş.', slug: 'baska' });
});

describe('sessions', () => {
  it('keeps only a hash of the session secret, and takes the organization only from login', async () => {
    const start = await exports.default.fetch(
      'https://hr.2earl.com/auth/login?org=org_someone_else&next=/app',
      { redirect: 'manual' },
    );
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    const cb = await exports.default.fetch(
      `https://hr.2earl.com/auth/callback?code=good_code&state=${encodeURIComponent(state)}`,
      { headers: { cookie: start.headers.get('set-cookie')!.split(';')[0]! }, redirect: 'manual' },
    );
    const secret = cb.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-hr_session='))!
      .split(';')[0]!
      .split('=')[1]!;
    const rows = await env.DB.prepare('SELECT id, org_id FROM console_sessions').all<{
      id: string;
      org_id: string | null;
    }>();
    expect(rows.results).toHaveLength(1);
    expect(rows.results[0]!.id).not.toBe(secret);
    expect(rows.results[0]!.id).toBe(await sessionKey(secret));
    // The stand-in's token names org_acme; the asked-for org_someone_else is not trusted.
    expect(rows.results[0]!.org_id).toBe('org_acme');
  });

  it('refuses an old or nonce-carrying logout token', async () => {
    const { publicKey, privateKey } = await generateKeyPair('ES256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'k1';
    await authServer.testSetJwks({ keys: [jwk] });
    const token = (iat: number, extra: Record<string, unknown> = {}) =>
      new SignJWT({
        events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
        ...extra,
      })
        .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'logout+jwt' })
        .setIssuer('https://login.2earl.com')
        .setAudience('https://hr.2earl.com/auth/client.json')
        .setSubject('usr_1')
        .setIssuedAt(iat)
        .setExpirationTime(iat + 3600)
        .sign(privateKey);
    const post = async (t: string) =>
      (
        await exports.default.fetch('https://hr.2earl.com/auth/backchannel-logout', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ logout_token: t }).toString(),
        })
      ).status;
    const now = Math.floor(Date.now() / 1000);
    expect(await post(await token(now - 3600))).toBe(400);
    expect(await post(await token(now, { nonce: 'n' }))).toBe(400);
    expect(await post(await token(now))).toBe(200);
  });
});

describe('leave', () => {
  it('shows a member only their own leave; reasons and sick leave stay private', async () => {
    const ayse = await person(ADMIN, ORG, {
      full_name: 'Ayşe',
      email: 'a@s.org',
      user_id: 'usr_ayse',
    });
    const zeynep = await person(ADMIN, ORG, {
      full_name: 'Zeynep',
      email: 'z@s.org',
      user_id: 'usr_zeynep',
    });
    const policy = await policyOf(ORG);
    await call(`Bearer t:usr_zeynep:${ORG}:hr:console`, `/v1/orgs/${ORG}/leave/requests`, {
      person_id: zeynep,
      policy_id: policy,
      start_date: '2026-12-14',
      end_date: '2026-12-14',
      reason: 'Doktor randevusu',
    });
    await login.testDeny('hr:leave.approve');
    const AYSE = `Bearer t:usr_ayse:${ORG}:hr:console`;
    const list = await json<{ requests: unknown[] }>(
      await call(AYSE, `/v1/orgs/${ORG}/leave/requests`),
    );
    expect(list.requests).toEqual([]);
    const others = await call(AYSE, `/v1/orgs/${ORG}/leave/balances?person_id=${zeynep}`);
    expect(others.status).toBe(403);
    expect(ayse).toBeTruthy();
  });

  it('refuses another organization’s person or leave type', async () => {
    const mine = await person(ADMIN, ORG, { full_name: 'Ali', email: 'ali@s.org' });
    const theirs = await person(OTHER_ADMIN, OTHER, { full_name: 'Veli', email: 'veli@b.org' });
    const theirPolicy = await policyOf(OTHER);
    await call(OTHER_ADMIN, `/v1/orgs/${OTHER}/leave/balances`, {
      person_id: theirs,
      policy_id: theirPolicy,
      year: 2026,
      entitled_days: 14,
    });
    // Trying to overwrite the other organization's balance through this one.
    const hijack = await call(ADMIN, `/v1/orgs/${ORG}/leave/balances`, {
      person_id: theirs,
      policy_id: theirPolicy,
      year: 2026,
      entitled_days: 0,
    });
    expect(hijack.status).toBe(404);
    const kept = await env.DB.prepare(
      'SELECT entitled_days FROM leave_balances WHERE person_id = ?',
    )
      .bind(theirs)
      .first<{ entitled_days: number }>();
    expect(kept?.entitled_days).toBe(14);
    const foreignPolicy = await call(ADMIN, `/v1/orgs/${ORG}/leave/requests`, {
      person_id: mine,
      policy_id: theirPolicy,
      start_date: '2026-12-14',
      end_date: '2026-12-14',
    });
    expect(foreignPolicy.status).toBe(404);
  });

  it('lets a person’s manager or a people steward decide, not every approver', async () => {
    const mehmet = await person(ADMIN, ORG, {
      full_name: 'Mehmet',
      email: 'm@s.org',
      user_id: 'usr_mehmet',
    });
    const ayse = await person(ADMIN, ORG, {
      full_name: 'Ayşe',
      email: 'a@s.org',
      user_id: 'usr_ayse',
      manager_id: mehmet,
    });
    const req = await json<{ id: string }>(
      await call(`Bearer t:usr_ayse:${ORG}:hr:console`, `/v1/orgs/${ORG}/leave/requests`, {
        person_id: ayse,
        policy_id: await policyOf(ORG),
        start_date: '2026-12-14',
        end_date: '2026-12-14',
      }),
    );
    await login.testDeny('hr:people.write');
    const decide = (token: string) =>
      call(token, `/v1/orgs/${ORG}/leave/requests/${req.id}/decision`, { decision: 'approved' });
    expect((await decide(`Bearer t:usr_hiring:${ORG}:hr:console`)).status).toBe(403);
    expect((await decide(`Bearer t:usr_mehmet:${ORG}:hr:console`)).status).toBe(200);
  });
});

describe('audit chain', () => {
  it('keeps every entry and the chain when many are written at once', async () => {
    const before = await verifyAuditChain(env.DB, ORG);
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        appendAudit(env.DB, {
          org_id: ORG,
          at: 1,
          actor_type: 'system',
          actor_id: 'test',
          action: 'test.concurrent',
          target_type: 'org',
          target_id: String(i),
        }),
      ),
    );
    const after = await verifyAuditChain(env.DB, ORG);
    expect(after.valid).toBe(true);
    expect(after.count).toBe(before.count + 12);
  });
});

describe('sensitive acts need a recent second factor', () => {
  it('refuses pay, exports, erasure and credentials without one', async () => {
    const WEAK = `Bearer w:usr_admin:${ORG}:hr:console`;
    const p = await person(ADMIN, ORG, { full_name: 'Ali', email: 'ali@s.org' });
    const cases: [string, string, unknown?, string?][] = [
      ['GET', `/v1/orgs/${ORG}/payroll/summary`],
      ['GET', `/v1/orgs/${ORG}/payroll/summary.csv`],
      ['GET', `/v1/orgs/${ORG}/people/${p}/export`],
      [
        'POST',
        `/v1/orgs/${ORG}/people/${p}/compensation`,
        { monthly_amount: 1, effective_from: '2026-01-01' },
      ],
      ['GET', `/v1/orgs/${ORG}/service-accounts`],
      ['PATCH', `/v1/orgs/${ORG}/settings`, { response_sla_days: 3 }],
      ['POST', `/v1/orgs/${ORG}/compliance/retention`, {}],
    ];
    for (const [method, path, body] of cases) {
      const res = await call(WEAK, path, body ?? (method === 'GET' ? undefined : {}), method);
      expect(res.status, path).toBe(403);
      expect((await json<{ error: string }>(res)).error, path).toBe('step_up_required');
      expect(
        (await call(ADMIN, path, body ?? (method === 'GET' ? undefined : {}), method)).status,
        path,
      ).toBeLessThan(400);
    }
  });

  it('keeps service accounts from managing credentials', async () => {
    const res = await call(`Bearer sa:sa_1:${ORG}:hr:console`, `/v1/orgs/${ORG}/service-accounts`);
    expect(res.status).toBe(403);
  });

  it('hides pay in the console until a strong sign-in', async () => {
    const weak = await consoleCookie('usr_admin', ORG, { strong: false });
    const html = await (
      await exports.default.fetch('https://hr.2earl.com/app?tab=payroll', {
        headers: { cookie: weak },
      })
    ).text();
    expect(html).toContain('aal2=1');
  });
});

describe('candidates', () => {
  it('give every applicant a private page with the answers, and let them withdraw or erase', async () => {
    const job = await json<{ id: string }>(
      await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Analist',
        department: 'Finans',
        location: 'İzmir',
        employment_type: 'full_time',
        remote_policy: 'hybrid',
        description: 'Verilere emanet gözüyle bakan bir analist.',
      }),
    );
    await call(ADMIN, `/v1/orgs/${ORG}/jobs/${job.id}`, { status: 'published' }, 'PATCH');
    const applied = await json<{ id: string; status_url: string }>(
      await call('', `/v1/public/orgs/guvenlik/jobs/${job.id}/apply`, {
        full_name: 'Elif Demir',
        email: 'elif@example.org',
        consent: true,
      }),
    );
    expect(applied.status_url).toMatch(
      /^https:\/\/hr\.2earl\.com\/careers\/status\/[A-Za-z0-9_-]{43}$/,
    );
    const stored = await env.DB.prepare('SELECT status_token_hash FROM candidates WHERE id = ?')
      .bind(applied.id)
      .first<{ status_token_hash: string }>();
    expect(applied.status_url).not.toContain(stored!.status_token_hash);

    await call(ADMIN, `/v1/orgs/${ORG}/candidates/${applied.id}/respond`, {
      kind: 'acknowledgement',
    });
    const path = new URL(applied.status_url).pathname;
    const page = await exports.default.fetch(`https://hr.2earl.com${path}`);
    expect(page.status).toBe(200);
    expect(page.headers.get('referrer-policy')).toBe('no-referrer');
    const html = await page.text();
    expect(html).toContain('Başvurunuzun durumu');
    expect(html).toContain('Güvenlik A.Ş.');
    expect(html).toContain('Başvurumu geri çek');

    expect(
      (await exports.default.fetch(`https://hr.2earl.com${path}/withdraw`, { method: 'POST' }))
        .status,
    ).toBe(200);
    const after = await env.DB.prepare('SELECT stage, closure_reason FROM candidates WHERE id = ?')
      .bind(applied.id)
      .first();
    expect(after).toEqual({ stage: 'archived', closure_reason: 'withdrawn' });

    expect(
      (await exports.default.fetch(`https://hr.2earl.com${path}/erase`, { method: 'POST' })).status,
    ).toBe(200);
    expect(
      await env.DB.prepare('SELECT COUNT(*) AS n FROM candidates WHERE id = ?')
        .bind(applied.id)
        .first(),
    ).toEqual({ n: 0 });
    expect((await exports.default.fetch(`https://hr.2earl.com${path}`)).status).toBe(404);
    expect(
      (await exports.default.fetch('https://hr.2earl.com/careers/status/not-a-real-link')).status,
    ).toBe(404);
  });

  it('are hired only after an interview or an offer', async () => {
    const job = await json<{ id: string }>(
      await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Analist',
        department: 'Finans',
        location: 'İzmir',
        employment_type: 'full_time',
        remote_policy: 'hybrid',
        description: 'Verilere emanet gözüyle bakan bir analist.',
      }),
    );
    await call(ADMIN, `/v1/orgs/${ORG}/jobs/${job.id}`, { status: 'published' }, 'PATCH');
    const cand = await json<{ id: string }>(
      await call('', `/v1/public/orgs/guvenlik/jobs/${job.id}/apply`, {
        full_name: 'Can',
        email: 'can@example.org',
        consent: true,
      }),
    );
    expect((await call(ADMIN, `/v1/orgs/${ORG}/candidates/${cand.id}/hire`, {})).status).toBe(409);
  });
});

describe('pages', () => {
  it('load nothing from other origins and send strict headers', async () => {
    const res = await exports.default.fetch('https://hr.2earl.com/');
    const html = await res.text();
    expect(html).not.toMatch(/googleapis|gstatic/);
    expect(html).toContain('/assets/readex-pro-latin.woff2');
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).not.toMatch(/googleapis|gstatic/);
    expect(csp).toContain("object-src 'none'");
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
    const font = await exports.default.fetch('https://hr.2earl.com/assets/readex-pro-latin.woff2');
    expect(font.headers.get('content-type')).toBe('font/woff2');
    expect((await font.arrayBuffer()).byteLength).toBeGreaterThan(20000);
  });
});
