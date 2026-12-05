import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from './http';
import { type Lang, pickLang } from './i18n';

/**
 * The page's language. The 2earl account has one language for login and every 2earl app
 * (login DESIGN §4.31): signed in, hr shows it and saves a choice made here, so a language picked
 * in any app is the language of all of them. Order: `?lang=`, then (signed in) the account's,
 * then this browser's `__Host-lang` cookie, then `Accept-Language`, then Turkish. Asking login
 * fails soft: the cookie decides.
 */
export const LANG_COOKIE = 'lang';
const LANG_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export const isLang = (value: unknown): value is Lang => value === 'tr' || value === 'en';

interface LocaleRpc {
  accountLocale?(userId: string): Promise<string | null>;
  setAccountLocale?(userId: string, locale: string): Promise<boolean>;
}

export async function readAccountLocale(binding: unknown, userId: string): Promise<Lang | null> {
  try {
    const login = binding as LocaleRpc | undefined;
    if (typeof login?.accountLocale !== 'function') return null;
    const locale = await login.accountLocale(userId);
    return isLang(locale) ? locale : null;
  } catch {
    return null;
  }
}

export async function saveAccountLocale(
  binding: unknown,
  userId: string,
  lang: Lang,
): Promise<void> {
  try {
    const login = binding as LocaleRpc | undefined;
    if (typeof login?.setAccountLocale === 'function') await login.setAccountLocale(userId, lang);
  } catch {
    // The cookie keeps the choice here; login learns it next time.
  }
}

function remember(c: Context<AppEnv>, lang: Lang): void {
  setCookie(c, LANG_COOKIE, lang, {
    prefix: 'host',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: LANG_COOKIE_MAX_AGE,
  });
}

/** Resolves (and remembers) the language for this request; `userId` when signed in. */
export async function resolveLang(c: Context<AppEnv>, userId: string | null): Promise<Lang> {
  const chosen = c.req.query('lang');
  const remembered = getCookie(c, LANG_COOKIE, 'host');
  if (isLang(chosen)) {
    if (remembered !== chosen) remember(c, chosen);
    if (userId) c.executionCtx.waitUntil(saveAccountLocale(c.env.AUTH_SERVER, userId, chosen));
    return chosen;
  }
  if (userId) {
    const account = await readAccountLocale(c.env.AUTH_SERVER, userId);
    if (account) {
      if (remembered !== account) remember(c, account);
      return account;
    }
  }
  if (isLang(remembered)) return remembered;
  return pickLang(c.req.header('accept-language'));
}

/**
 * Where "Sign out" goes once hr's session has ended: login's sign-out screen, which asks whether
 * to sign out of only hr, of every 2earl app in this browser, or everywhere (login DESIGN §4.11).
 */
export function loginSignOutUrl(loginOrigin: string, clientId: string, home: string): string {
  const url = new URL('/oidc/logout', loginOrigin);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('post_logout_redirect_uri', home);
  return url.toString();
}
