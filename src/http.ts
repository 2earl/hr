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
  c.header('referrer-policy', 'strict-origin-when-cross-origin');
  c.header('x-frame-options', 'DENY');
  c.header(
    'content-security-policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'",
  );
};
