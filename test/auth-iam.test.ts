import { env, exports } from 'cloudflare:workers';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteOrganizationData, deleteUserData, exportUserData } from '../src/account-events';
import { HR_SERVICE_MANIFEST } from '../src/domain/authz-manifest';

const authzTest = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testSetDown(v: boolean): Promise<void>;
  testDeny(action: string): Promise<void>;
  testBoundary(action: string): Promise<void>;
};

const authServerTest = env.AUTH_SERVER as unknown as {
  testSetJwks(jwks: unknown): Promise<void>;
};

describe('2earl ecosystem auth, IAM & AccountEvents', () => {
  beforeEach(async () => {
    await authzTest.testReset();
    await authzTest.testSetDown(false);
    await env.DB.exec(
      'DELETE FROM console_sessions; DELETE FROM orgs; DELETE FROM people; DELETE FROM jobs; DELETE FROM candidates; DELETE FROM audit_logs;',
    );
  });

  it('exposes healthz and canonical 2earl service & Authz manifest', async () => {
    const health = await exports.default.fetch('https://hr.2earl.com/healthz');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, service: 'hr', region: 'eu' });

    const manifestRes = await exports.default.fetch('https://hr.2earl.com/v1/manifest.json');
    expect(manifestRes.status).toBe(200);
    const manifest = (await manifestRes.json()) as typeof HR_SERVICE_MANIFEST;
    expect(manifest.id).toBe('hr');
    expect(manifest.resource).toBe('https://hr.2earl.com');
    expect(manifest.authz.customers).toBe(true);
    expect(manifest.authz.roles['hr:recruiter']).toBeDefined();
    expect(manifest.authz.roles['hr:hiring_manager']).toBeDefined();
    expect(manifest.authz.roles['hr:people_admin']).toBeDefined();
    expect(manifest.authz.roles['hr:viewer']).toBeDefined();
    expect(manifest.authz.roles['hr:support']?.assignable).toBe('platform');
  });

  it('serves OAuth 2.1 Client ID Metadata Document and completes PKCE login + backchannel logout', async () => {
    const cimdRes = await exports.default.fetch('https://hr.2earl.com/auth/client.json');
    expect(cimdRes.status).toBe(200);
    const cimd = (await cimdRes.json()) as {
      client_id: string;
      token_endpoint_auth_method: string;
      backchannel_logout_uri: string;
    };
    expect(cimd.client_id).toBe('https://hr.2earl.com/auth/client.json');
    expect(cimd.token_endpoint_auth_method).toBe('none');
    expect(cimd.backchannel_logout_uri).toBe('https://hr.2earl.com/auth/backchannel-logout');

    const loginRes = await exports.default.fetch(
      'https://hr.2earl.com/auth/login?org=org_acme&next=/app',
      { redirect: 'manual' },
    );
    expect(loginRes.status).toBe(302);
    const location = new URL(loginRes.headers.get('location')!);
    expect(location.origin).toBe('https://login.2earl.com');
    expect(location.searchParams.get('scope')).toBe('hr:console');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('organization')).toBe('org_acme');
    const state = location.searchParams.get('state')!;
    const loginCookie = loginRes.headers.get('set-cookie')!.split(';')[0]!;

    const cbRes = await exports.default.fetch(
      `https://hr.2earl.com/auth/callback?code=good_code&state=${encodeURIComponent(state)}&iss=${encodeURIComponent('https://login.2earl.com')}`,
      {
        headers: { cookie: loginCookie },
        redirect: 'manual',
      },
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toBe('/app');
    const sessionCookie = cbRes.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-hr_session='))!
      .split(';')[0]!;

    const unauthApp = await exports.default.fetch('https://hr.2earl.com/app', {
      redirect: 'manual',
    });
    expect(unauthApp.status).toBe(302);
    expect(unauthApp.headers.get('location')).toBe('/auth/login?next=/app');

    const meRes = await exports.default.fetch('https://hr.2earl.com/auth/me', {
      headers: { cookie: sessionCookie },
    });
    expect(meRes.status).toBe(200);
    expect(await meRes.json()).toMatchObject({ user_id: 'usr_1', org_id: 'org_acme' });

    const appRes = await exports.default.fetch('https://hr.2earl.com/app', {
      headers: { cookie: sessionCookie },
    });
    expect(appRes.status).toBe(200);
    expect(await appRes.text()).toContain('org_acme');

    // OIDC Back-Channel Logout
    const { publicKey, privateKey } = await generateKeyPair('ES256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'k1';
    await authServerTest.testSetJwks({ keys: [jwk] });

    const logoutJwt = await new SignJWT({
      sid: 'sid_test_1',
      events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
    })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'logout+jwt' })
      .setIssuer('https://login.2earl.com')
      .setAudience('https://hr.2earl.com/auth/client.json')
      .setSubject('usr_1')
      .setIssuedAt()
      .setExpirationTime('2m')
      .sign(privateKey);

    const bclRes = await exports.default.fetch('https://hr.2earl.com/auth/backchannel-logout', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ logout_token: logoutJwt }).toString(),
    });
    expect(bclRes.status).toBe(200);

    const meAfter = await exports.default.fetch('https://hr.2earl.com/auth/me', {
      headers: { cookie: sessionCookie },
    });
    expect(meAfter.status).toBe(401);
  });

  it('enforces Authorization Service Binding (checkIam / explain) and fails closed on outage', async () => {
    const token = 'Bearer t:usr_1:org_acme:hr:jobs.read';

    // Explicit IAM deny
    await authzTest.testDeny('hr:jobs.read');
    const denied = await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_acme/jobs', {
      headers: { authorization: token },
    });
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: 'forbidden', reason: 'explicit_deny' });

    // Boundary block
    await authzTest.testReset();
    await authzTest.testBoundary('hr:jobs.read');
    const bounded = await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_acme/jobs', {
      headers: { authorization: token },
    });
    expect(bounded.status).toBe(403);
    expect(await bounded.json()).toEqual({ error: 'forbidden', reason: 'boundary_blocked' });

    // Fail closed when AUTHZ is down -> 503
    await authzTest.testSetDown(true);
    const unavailable = await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_acme/jobs', {
      headers: { authorization: token },
    });
    expect(unavailable.status).toBe(503);
  });

  it('supports AccountEvents exportUser, deleteUser, and deleteOrganization', async () => {
    const token = 'Bearer t:usr_del:org_del:hr:console';
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: token, 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'org_del', name: 'Delete Co', slug: 'delete-co' }),
    });
    await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_del/people', {
      method: 'POST',
      headers: { authorization: token, 'content-type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Ada Lovelace',
        email: 'ada@delete.co',
        title: 'Engineer',
        department: 'Engineering',
        employment_type: 'full_time',
        start_date: '2026-12-01',
        user_id: 'usr_del',
      }),
    });

    const exported = (await exportUserData(env, 'usr_del')) as {
      service: string;
      people: unknown[];
    };
    expect(exported.service).toBe('hr');
    expect(exported.people.length).toBe(1);

    await deleteUserData(env, 'usr_del', 1700000000);
    const exportedAfter = (await exportUserData(env, 'usr_del')) as {
      people: unknown[];
    };
    expect(exportedAfter.people.length).toBe(0);

    await deleteOrganizationData(env, 'org_del', 1700000100);
    const orgRow = await env.DB.prepare('SELECT status FROM orgs WHERE id = ?')
      .bind('org_del')
      .first<{ status: string }>();
    expect(orgRow?.status).toBe('suspended');
  });

  it('manages org HR service accounts via login SA Service Binding (WP-09)', async () => {
    const token = 'Bearer t:usr_admin:org_sa:hr:console';
    const createSa = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_sa/service-accounts',
      {
        method: 'POST',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Careers Sync', scopes: ['hr:jobs.read'] }),
      },
    );
    expect(createSa.status).toBe(201);
    const created = (await createSa.json()) as { account: { id: string }; secret: string };
    expect(created.account.id).toBe('sa_1');
    expect(created.secret).toBe('sec_test_123');

    const listSa = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_sa/service-accounts',
      { headers: { authorization: token } },
    );
    expect(listSa.status).toBe(200);
    const listed = (await listSa.json()) as { accounts: { id: string }[] };
    expect(listed.accounts).toHaveLength(1);

    const delSa = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_sa/service-accounts/${created.account.id}`,
      { method: 'DELETE', headers: { authorization: token } },
    );
    expect(delSa.status).toBe(200);
  });
});
