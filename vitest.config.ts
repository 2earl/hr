import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The Claude Messages API, as far as HR uses it: records what was sent (GET /__last) so tests can
// check that personal details never leave, and can be told to fail (POST /__fail).
const claudeStandIn = {
  name: 'claude',
  modules: true,
  compatibilityDate: '2026-11-01',
  script: `
    let last = null;
    let failing = false;
    export default {
      async fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === '/__last') return Response.json(last);
        if (url.pathname === '/__fail') { failing = (await request.text()) === 'on'; return new Response('ok'); }
        if (url.pathname === '/__reset') { last = null; failing = false; return new Response('ok'); }
        last = { headers: { key: request.headers.get('x-api-key'), version: request.headers.get('anthropic-version') }, body: await request.json() };
        if (failing) return new Response('{"type":"error"}', { status: 529 });
        return Response.json({
          id: 'msg_test', type: 'message', role: 'assistant', stop_reason: 'end_turn',
          content: [{ type: 'text', text: 'Taslak metin.' }],
        });
      },
    };
  `,
};

// Cloudflare Email Service, as far as HR uses it: keeps what was sent (GET /__sent).
const mailStandIn = {
  name: 'mail',
  modules: true,
  compatibilityDate: '2026-11-01',
  script: `
    let sent = [];
    export default {
      async fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === '/__sent') return Response.json(sent);
        if (url.pathname === '/__reset') { sent = []; return new Response('ok'); }
        sent.push(await request.json());
        return new Response('ok');
      },
    };
  `,
};

const loginStandIn = {
  name: 'login',
  modules: true,
  compatibilityDate: '2026-11-01',
  script: `
    import { WorkerEntrypoint } from 'cloudflare:workers';

    const state = {
      down: false,
      denyActions: new Set(),
      boundaryActions: new Set(),
      lastQuery: null,
      jwks: null,
      tokens: new Map(),
      // Organization setup: the caller's role in login, whether they are HR staff, and what
      // login answers to turning HR on.
      orgRole: 'owner',
      hrStaff: false,
      selfEnrol: { ok: true, status: 'active', enrolled: true },
      enrolCalls: [],
      memberships: [],
      created: [],
      // The account's language (login DESIGN §4.31), by user ID.
      locales: new Map(),
    };

    export class Authorization extends WorkerEntrypoint {
      async check(q) {
        if (state.down) throw new Error('login_down');
        state.lastQuery = q;
        const allowed = !state.denyActions.has(q.action) && !state.boundaryActions.has(q.action);
        return { decision: allowed };
      }
      async explain(q) {
        if (state.down) throw new Error('login_down');
        state.lastQuery = q;
        if (state.boundaryActions.has(q.action)) {
          return {
            allowed: false,
            reason: 'boundary_blocked',
            rbacAllowed: true,
            iamDecision: 'neutral',
            boundaryBlocked: true,
            matchedPolicies: [{ id: 'pol_b', name: 'boundary', effect: 'deny', isBoundary: true }],
            roles: ['hr:org_owner'],
          };
        }
        if (state.denyActions.has(q.action)) {
          return {
            allowed: false,
            reason: 'explicit_deny',
            rbacAllowed: true,
            iamDecision: 'deny',
            boundaryBlocked: false,
            matchedPolicies: [{ id: 'pol_d', name: 'deny', effect: 'deny', isBoundary: false }],
            roles: ['hr:org_owner'],
          };
        }
        return {
          allowed: true,
          reason: 'rbac_allow',
          rbacAllowed: true,
          iamDecision: 'allow',
          boundaryBlocked: false,
          matchedPolicies: [],
          roles: ['hr:org_owner'],
        };
      }
      async checkIam(q) {
        if (state.down) throw new Error('login_down');
        if (state.boundaryActions.has(q.action)) {
          return {
            decision: 'neutral',
            boundaryBlocked: true,
            matchedPolicies: [{ id: 'pol_b', name: 'boundary', effect: 'deny', isBoundary: true }],
          };
        }
        if (state.denyActions.has(q.action)) {
          return {
            decision: 'deny',
            boundaryBlocked: false,
            matchedPolicies: [{ id: 'pol_d', name: 'deny', effect: 'deny', isBoundary: false }],
          };
        }
        return { decision: 'allow', boundaryBlocked: false, matchedPolicies: [] };
      }
      async permissionsOf(q) {
        if (state.down) throw new Error('login_down');
        if (q && q.orgId === null) {
          return { permissions: state.hrStaff ? ['hr:tenants.manage'] : [], roles: [], baseRole: null };
        }
        return { permissions: ['hr:jobs.read'], roles: ['hr:org_owner'], baseRole: 'owner' };
      }
      async enrol({ orgId, by }) {
        if (state.down) throw new Error('login_down');
        state.enrolCalls.push({ via: 'staff', orgId, by });
        return { status: 'active', enrolled: true, orgId };
      }
      async testReset() {
        state.down = false;
        state.denyActions.clear();
        state.boundaryActions.clear();
        state.lastQuery = null;
        state.orgRole = 'owner';
        state.hrStaff = false;
        state.selfEnrol = { ok: true, status: 'active', enrolled: true };
        state.enrolCalls = [];
        state.memberships = [];
        state.created = [];
      }
      async testMemberships(list) { state.memberships = list; }
      async testOrgRole(role) { state.orgRole = role; }
      async testHrStaff(v) { state.hrStaff = v; }
      async testSelfEnrol(answer) { state.selfEnrol = answer; }
      async testEnrolCalls() { return state.enrolCalls; }
      async testSetDown(v) { state.down = v; }
      async testDeny(action) { state.denyActions.add(action); }
      async testBoundary(action) { state.boundaryActions.add(action); }
      async testLastQuery() { return state.lastQuery; }
    }

    export class OrganizationDirectory extends WorkerEntrypoint {
      async membershipsOf() {
        if (state.down) throw new Error('login_down');
        return state.memberships;
      }
      async roleOf() {
        if (state.down) throw new Error('login_down');
        return state.orgRole;
      }
      async members() { return []; }
    }

    export class OrganizationProvisioning extends WorkerEntrypoint {
      async hasAddress() { return true; }
      async create() { return { ok: true }; }
      async createSelfService({ ownerId, name, service }) {
        if (state.down) throw new Error('login_down');
        state.created.push({ ownerId, name, service });
        return { ok: true, orgId: 'org_made_' + state.created.length };
      }
      async testCreated() { return state.created; }
      async enrolSelfService({ userId, orgId, service }) {
        if (state.down) throw new Error('login_down');
        state.enrolCalls.push({ via: 'self_service', orgId, by: userId, service });
        return state.selfEnrol;
      }
    }

    const serviceAccounts = [];

    export class ServiceAccounts extends WorkerEntrypoint {
      async list() {
        return { ok: true, accounts: serviceAccounts, scopes: ['hr:jobs.read', 'hr:candidates.read'] };
      }
      async create({ name, scopes }) {
        const account = { id: 'sa_' + (serviceAccounts.length + 1), name, scopes, status: 'active' };
        serviceAccounts.push(account);
        return { ok: true, account, secret: 'sec_test_123' };
      }
      async remove({ accountId }) {
        const idx = serviceAccounts.findIndex((a) => a.id === accountId);
        if (idx === -1) return { ok: false, reason: 'not_found' };
        serviceAccounts.splice(idx, 1);
        return { ok: true };
      }
    }

    export default class LoginWorker extends WorkerEntrypoint {
      async accountLocale(userId) {
        return state.locales.get(userId) ?? null;
      }
      async setAccountLocale(userId, locale) {
        // Kept only for "lang-" accounts, so other tests' ?lang= choices don't follow them.
        if (userId.startsWith('lang-')) state.locales.set(userId, locale);
        return true;
      }
      async validateToken(_resource, token) {
        if (state.down) throw new Error('login_down');
        // Format: t:<userId>:<orgId>:<scope1,scope2>
        // Format: sa:<id>:<orgId>:<scopes> is a service account's token.
        // Format: w:<userId>:<orgId>:<scopes> is a person's token without a recent second factor.
        if (token.startsWith('t:') || token.startsWith('sa:') || token.startsWith('w:')) {
          const [kind, userId, orgId, scopesRaw] = token.split(':');
          return {
            userId,
            clientId: 'test-client',
            scope: scopesRaw ? scopesRaw.split(',') : ['hr:console'],
            expiresAt: Math.floor(Date.now() / 1000) + 900,
            props: {
              org: orgId || null,
              aal2At: kind === 'w' ? null : Math.floor(Date.now() / 1000),
              sid: 'sid_test_1',
              ...(kind === 'sa' ? { kind: 'service_account' } : {}),
            },
          };
        }
        return state.tokens.get(token) ?? null;
      }
      async validateRequest(resource, req) {
        if (state.down) throw new Error('login_down');
        const auth = req.authorization || '';
        const token = auth.replace(/^(Bearer|DPoP) /i, '');
        const v = await this.validateToken(resource, token);
        if (!v) {
          return {
            ok: false,
            error: 'invalid_token',
            description: 'invalid',
            wwwAuthenticate: 'Bearer error="invalid_token"',
          };
        }
        return { ok: true, token: v };
      }
      async testSetJwks(jwks) {
        state.jwks = jwks;
      }
      async fetch(req) {
        const url = new URL(req.url);
        if (url.pathname === '/oauth/token') {
          const body = await req.text();
          const params = new URLSearchParams(body);
          const code = params.get('code');
          if (code === 'good_code') {
            return Response.json({ access_token: 't:usr_1:org_acme:hr:console', token_type: 'Bearer' });
          }
          return Response.json({ error: 'invalid_grant' }, { status: 400 });
        }
        if (url.pathname === '/.well-known/jwks.json') {
          return Response.json(state.jwks ?? { keys: [] });
        }
        return new Response('not found', { status: 404 });
      }
    }
  `,
};

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            ANTHROPIC_API_KEY: 'test-key',
          },
          serviceBindings: { CLAUDE: 'claude', MAIL_RELAY: 'mail' },
          workers: [loginStandIn, claudeStandIn, mailStandIn],
        },
      }),
    ],
    test: {
      setupFiles: ['./test/apply-migrations.ts'],
    },
  };
});
