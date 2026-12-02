import type { Context } from 'hono';
import { type AppEnv, type AuthContextVars, problem } from '../http';

export interface ActorClaim {
  sub: string;
  client_id?: string;
  act?: ActorClaim;
}

export interface ValidatedToken {
  userId: string;
  clientId: string;
  scope: string[];
  expiresAt: number;
  jkt?: string | null;
  act?: ActorClaim | null;
  props?: {
    aal2At?: unknown;
    kind?: unknown;
    org?: unknown;
    act?: ActorClaim;
    sid?: unknown;
  };
}

type ValidateRequestResult =
  | { ok: true; token: ValidatedToken }
  | {
      ok: false;
      error: 'invalid_request' | 'invalid_token' | 'invalid_dpop_proof';
      description: string;
      wwwAuthenticate: string;
    };

export interface AuthServerBinding {
  validateToken(resource: string, token: string): Promise<ValidatedToken | null>;
  validateRequest?(
    resource: string,
    request: { authorization: string | null; dpop: string | null; method: string; url: string },
  ): Promise<ValidateRequestResult>;
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

const TOKEN_HDR = /^(Bearer|DPoP) ([\x21-\x7e]{8,8192})$/i;

const toSeconds = (t: unknown): number | null =>
  typeof t === 'number' && t > 0 ? (t > 1e12 ? Math.floor(t / 1000) : Math.floor(t)) : null;

export async function validateBearerRequest(
  c: Context<AppEnv>,
): Promise<AuthContextVars | Response> {
  const header = c.req.header('authorization') ?? '';
  const m = TOKEN_HDR.exec(header);
  if (!m) return problem(c, 401, 'missing_token');

  const auth = c.env.AUTH_SERVER as unknown as AuthServerBinding;
  let validated: ValidatedToken | null;
  try {
    if (typeof auth.validateRequest === 'function') {
      const res = await auth.validateRequest(c.env.RESOURCE, {
        authorization: header,
        dpop: c.req.header('dpop') ?? null,
        method: c.req.method,
        url: c.req.url,
      });
      if (!res.ok) {
        const code = res.error === 'invalid_dpop_proof' ? 'invalid_dpop_proof' : 'invalid_token';
        const out = problem(c, 401, code);
        out.headers.set('www-authenticate', res.wwwAuthenticate);
        return out;
      }
      validated = res.token;
    } else {
      if ((m[1] ?? '').toLowerCase() === 'dpop') return problem(c, 401, 'invalid_token');
      validated = await auth.validateToken(c.env.RESOURCE, m[2] ?? '');
      if (!validated) return problem(c, 401, 'invalid_token');
    }
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }

  const isServiceAccount = validated.props?.kind === 'service_account';
  const orgId = typeof validated.props?.org === 'string' ? validated.props.org : null;
  return {
    subject: isServiceAccount
      ? { type: 'service_account', id: validated.userId }
      : { type: 'user', id: validated.userId },
    orgId,
    scopes: validated.scope,
    aal2At: toSeconds(validated.props?.aal2At),
    ip: c.req.header('cf-connecting-ip') ?? null,
    isServiceAccount,
  };
}
