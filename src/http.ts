import type { Context, MiddlewareHandler } from 'hono';
import type { Subject } from './authz';

export interface AuthContextVars {
  subject: Subject;
  orgId: string | null;
  scopes: string[];
  aal2At: number | null;
  ip: string | null;
  isServiceAccount: boolean;
  sessionId?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    auth?: AuthContextVars;
  };
};

export function getAuth(c: Context<AppEnv>): AuthContextVars {
  const auth = c.get('auth');
  if (!auth) throw new Error('missing_auth_context');
  return auth;
}

export function problem(
  c: Context<AppEnv>,
  status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 503,
  code: string,
  detail?: string,
): Response {
  const body: { error: string; detail?: string } = { error: code };
  if (detail) body.detail = detail;
  return c.json(body, status);
}

export async function readJson(c: Context<AppEnv>): Promise<Record<string, unknown> | null> {
  try {
    const body = (await c.req.json()) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header('x-content-type-options', 'nosniff');
  // A page may ask for a stricter one (the candidate's private status page: no-referrer).
  if (!c.res.headers.has('referrer-policy')) {
    c.header('referrer-policy', 'strict-origin-when-cross-origin');
  }
  c.header('x-frame-options', 'DENY');
  c.header('strict-transport-security', 'max-age=63072000; includeSubDomains');
  c.header('cross-origin-opener-policy', 'same-origin');
  c.header('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  // Everything is served from this origin: scripts, styles, the font. Forms post here, or to
  // login (sign-out goes on to login's screen).
  const login = c.env.LOGIN_ORIGIN;
  c.header(
    'content-security-policy',
    `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self' ${login}; frame-ancestors 'none'; base-uri 'self'; object-src 'none'`,
  );
};
