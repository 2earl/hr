import type { MiddlewareHandler } from 'hono';
import type { HrPermission } from './domain/authz-manifest';
import { type AppEnv, problem } from './http';
import { recentStrongSignIn } from './session';

export interface Subject {
  type: 'user' | 'service_account';
  id: string;
}

export interface ResourceRef {
  type: string;
  id: string;
}

export interface AuthzContext {
  scopes?: readonly string[];
  aal2At?: number | null;
  ip?: string | null;
}

export interface CheckQuery {
  subject: Subject;
  action: HrPermission;
  orgId?: string | null;
  resource?: ResourceRef;
  context?: AuthzContext;
}

export interface MatchedPolicy {
  id: string;
  name: string;
  effect: 'allow' | 'deny';
  isBoundary: boolean;
}

export interface CheckExplanation {
  allowed: boolean;
  reason:
    | 'explicit_deny'
    | 'boundary_blocked'
    | 'scope_limited'
    | 'rbac_allow'
    | 'iam_allow'
    | 'not_granted';
  rbacAllowed: boolean;
  iamDecision: 'allow' | 'deny' | 'neutral';
  boundaryBlocked: boolean;
  matchedPolicies: MatchedPolicy[];
  roles: string[];
}

export interface IamEvaluation {
  decision: 'allow' | 'deny' | 'neutral';
  boundaryBlocked: boolean;
  matchedPolicies: MatchedPolicy[];
}

interface AuthzBinding {
  check(q: CheckQuery): Promise<{ decision: boolean }>;
  explain(q: CheckQuery): Promise<CheckExplanation>;
  checkIam(q: CheckQuery): Promise<IamEvaluation>;
  permissionsOf(q: { subject: Subject; orgId?: string | null; context?: AuthzContext }): Promise<{
    permissions: string[];
    scoped?: Record<string, string[]>;
    roles: string[];
    baseRole: string | null;
  }>;
  customer?(q: {
    orgId: string;
  }): Promise<{ status: 'active' | 'suspended'; name: string; since: number } | null>;
  enrol?(q: {
    orgId: string;
    by: string;
  }): Promise<{ status: 'active' | 'suspended'; enrolled: boolean }>;
}

export class AuthzUnavailable extends Error {
  constructor() {
    super('authz_unavailable');
  }
}

function getAuthz(env: Env): AuthzBinding {
  return env.AUTHZ as unknown as AuthzBinding;
}

export async function explainAuthz(env: Env, query: CheckQuery): Promise<CheckExplanation> {
  try {
    return await getAuthz(env).explain(query);
  } catch {
    throw new AuthzUnavailable();
  }
}

export async function checkIam(env: Env, query: CheckQuery): Promise<IamEvaluation> {
  try {
    return await getAuthz(env).checkIam(query);
  } catch {
    throw new AuthzUnavailable();
  }
}

export async function checkPermission(env: Env, query: CheckQuery): Promise<boolean> {
  try {
    const res = await getAuthz(env).check(query);
    return res.decision;
  } catch {
    throw new AuthzUnavailable();
  }
}

export async function permissionsOf(
  env: Env,
  subject: Subject,
  orgId: string | null,
  context: AuthzContext = {},
): Promise<{ permissions: Set<string>; roles: string[] }> {
  try {
    const res = await getAuthz(env).permissionsOf({ subject, orgId, context });
    return { permissions: new Set(res.permissions), roles: res.roles };
  } catch {
    throw new AuthzUnavailable();
  }
}

interface OrgsBinding {
  roleOf(orgId: string, userId: string): Promise<string | null>;
  membershipsOf(
    userId: string,
  ): Promise<{ orgId: string; name: string; role: string; team: string | null }[]>;
}

interface ProvisionBinding {
  createSelfService(q: {
    ownerId: string;
    name: string;
    service: string;
  }): Promise<{ ok: true; orgId: string } | { ok: false; reason: string }>;
  enrolSelfService(q: {
    userId: string;
    orgId: string;
    service: string;
  }): Promise<
    | { ok: true; status: 'active' | 'suspended'; enrolled: boolean }
    | { ok: false; reason: string; removed?: true }
  >;
}

/**
 * What login said when someone asked to set an organization up in HR.
 * - `active` / `suspended`: HR is on for it in login (suspended by 2earl stays suspended).
 * - `not_allowed`: the caller is neither an owner or admin of that organization nor HR staff.
 * - `not_customer`: login won't have HR there (an app's team, or 2earl removed HR from it).
 */
export type HrEnrolment = 'active' | 'suspended' | 'not_allowed' | 'not_customer';

/**
 * Turns HR on in login for an organization, as the person asking is allowed to.
 *
 * Login decides, not HR: an owner or admin of the organization turns HR on for their own
 * organization (`OrganizationProvisioning.enrolSelfService`, HR is a self-service app); anyone
 * else must hold `hr:tenants.manage` across 2earl (`Authorization.enrol`). Nothing in HR is
 * made for an organization before login has answered: without this check anyone signed in could
 * claim any organization's ID, name and address here.
 *
 * Throws `AuthzUnavailable` when login can't be asked (fail closed).
 */
export async function enrolOrgInLogin(env: Env, orgId: string, by: string): Promise<HrEnrolment> {
  const bindings = env as unknown as { ORGS?: OrgsBinding; PROVISION?: ProvisionBinding };
  if (!bindings.ORGS || !bindings.PROVISION) throw new AuthzUnavailable();
  let role: string | null;
  try {
    role = await bindings.ORGS.roleOf(orgId, by);
  } catch {
    throw new AuthzUnavailable();
  }
  if (role === 'owner' || role === 'admin') {
    let answer: Awaited<ReturnType<ProvisionBinding['enrolSelfService']>>;
    try {
      answer = await bindings.PROVISION.enrolSelfService({ userId: by, orgId, service: 'hr' });
    } catch {
      throw new AuthzUnavailable();
    }
    if (answer.ok) return answer.status;
    return answer.reason === 'not_customer' ? 'not_customer' : 'not_allowed';
  }
  // Not this organization's owner or admin: only HR's own staff may, and login checks that.
  const binding = getAuthz(env);
  if (typeof binding.enrol !== 'function') throw new AuthzUnavailable();
  let held: { permissions: string[] };
  try {
    held = await binding.permissionsOf({ subject: { type: 'user', id: by }, orgId: null });
  } catch {
    throw new AuthzUnavailable();
  }
  if (!held.permissions.includes('hr:tenants.manage')) return 'not_allowed';
  try {
    return (await binding.enrol({ orgId, by })).status;
  } catch {
    // login refuses an organization that can't be HR's customer by throwing.
    return 'not_customer';
  }
}

/**
 * A new organization in login, made for HR by the signed-in person, who becomes its owner; HR
 * is turned on for it there (`OrganizationProvisioning.createSelfService`, HR is self-service).
 * Throws `AuthzUnavailable` when login can't be asked.
 */
export async function createOrgInLogin(
  env: Env,
  ownerId: string,
  name: string,
): Promise<{ ok: true; orgId: string } | { ok: false; reason: string }> {
  const provision = (env as unknown as { PROVISION?: ProvisionBinding }).PROVISION;
  if (!provision) throw new AuthzUnavailable();
  try {
    return await provision.createSelfService({ ownerId, name, service: 'hr' });
  } catch {
    throw new AuthzUnavailable();
  }
}

/**
 * Whether login allows the query (`explain` + `checkIam`): RBAC or IAM allows it, and no explicit
 * deny or permission boundary blocks it. Throws `AuthzUnavailable` when login can't be asked.
 */
export async function decide(
  env: Env,
  query: CheckQuery,
): Promise<{ allowed: true } | { allowed: false; reason: string }> {
  const [explanation, iam] = await Promise.all([explainAuthz(env, query), checkIam(env, query)]);
  if (iam.boundaryBlocked) return { allowed: false, reason: 'boundary_blocked' };
  if (iam.decision === 'deny') return { allowed: false, reason: 'explicit_deny' };
  if (!explanation.allowed) return { allowed: false, reason: explanation.reason };
  return { allowed: true };
}

/**
 * Whether the authenticated caller also holds `action` in the organization, for a decision made
 * inside a route (for example, people stewards reading a private ledger). Fails closed: throws
 * `AuthzUnavailable` when login can't be asked.
 */
export async function holds(
  env: Env,
  auth: { subject: Subject; scopes: string[]; aal2At: number | null; ip: string | null },
  orgId: string,
  action: HrPermission,
  resource?: ResourceRef,
): Promise<boolean> {
  const query: CheckQuery = {
    subject: auth.subject,
    action,
    orgId,
    context: { scopes: auth.scopes, aal2At: auth.aal2At, ip: auth.ip },
  };
  if (resource) query.resource = resource;
  return (await decide(env, query)).allowed;
}

/**
 * Whether the user is a member of the organization in login (any role). Throws
 * `AuthzUnavailable` when login can't be asked.
 */
/**
 * The active organizations the account belongs to, from login (read live). For the console when
 * the sign-in named none. Fails closed: unreachable → `AuthzUnavailable`.
 */
export async function organizationsOf(
  env: Env,
  userId: string,
): Promise<{ orgId: string; name: string; role: string; team: string | null }[]> {
  const orgs = (env as unknown as { ORGS?: OrgsBinding }).ORGS;
  if (!orgs) throw new AuthzUnavailable();
  try {
    return (await orgs.membershipsOf(userId)).map((m) => ({
      orgId: m.orgId,
      name: m.name,
      role: m.role,
      team: m.team ?? null,
    }));
  } catch {
    throw new AuthzUnavailable();
  }
}

/** The user's role in the organization per login (`owner`, `admin`, …), or null. */
export async function orgRoleOf(env: Env, orgId: string, userId: string): Promise<string | null> {
  const orgs = (env as unknown as { ORGS?: OrgsBinding }).ORGS;
  if (!orgs) throw new AuthzUnavailable();
  try {
    return await orgs.roleOf(orgId, userId);
  } catch {
    throw new AuthzUnavailable();
  }
}

export async function isOrgMember(env: Env, orgId: string, userId: string): Promise<boolean> {
  const orgs = (env as unknown as { ORGS?: OrgsBinding }).ORGS;
  if (!orgs) throw new AuthzUnavailable();
  try {
    return (await orgs.roleOf(orgId, userId)) !== null;
  } catch {
    throw new AuthzUnavailable();
  }
}

/**
 * Enforces an HR permission via login's `Authorization` Service Binding (`explain` + `checkIam`).
 * Fails closed with HTTP 503 if `AUTHZ` is unreachable.
 */
export function requirePermission(
  action: HrPermission,
  resourceFromParam?: { type: string; param: string },
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (!auth) return problem(c, 401, 'unauthorized');

    const orgId = c.req.param('orgId') ?? auth.orgId;
    if (!orgId) return problem(c, 400, 'missing_org_id');
    if (auth.orgId && auth.orgId !== orgId) return problem(c, 403, 'org_mismatch');

    const resourceId = resourceFromParam ? c.req.param(resourceFromParam.param) : undefined;
    const resource: ResourceRef | undefined =
      resourceFromParam && resourceId
        ? { type: resourceFromParam.type, id: resourceId }
        : undefined;

    const query: CheckQuery = {
      subject: auth.subject,
      action,
      orgId,
      context: {
        scopes: auth.scopes,
        aal2At: auth.aal2At,
        ip: auth.ip,
      },
    };
    if (resource) query.resource = resource;

    try {
      const verdict = await decide(c.env, query);
      if (!verdict.allowed) return c.json({ error: 'forbidden', reason: verdict.reason }, 403);
    } catch {
      return problem(c, 503, 'auth_unavailable');
    }

    await next();
  };
}

/**
 * For pay, full exports, erasure, organization settings and API credentials: the caller signed
 * in with a second factor (AAL2) within the last 12 hours. A person is sent to sign in again
 * with `aal2=1`; service accounts are refused unless `serviceAccounts` allows them.
 */
export function requireStepUp(
  options: { serviceAccounts?: boolean } = {},
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (!auth) return problem(c, 401, 'unauthorized');
    if (auth.subject.type === 'service_account') {
      if (!options.serviceAccounts) return problem(c, 403, 'people_only');
      await next();
      return;
    }
    if (!recentStrongSignIn(auth.aal2At)) {
      return c.json({ error: 'step_up_required', sign_in: '/auth/login?aal2=1&next=/app' }, 403);
    }
    await next();
  };
}
