/**
 * Setting HR up (WP-44): any organization name, a careers address, and an email address proven
 * by a code. An organization HR makes in login carries a mark ("· HR") so it is plain there what
 * it was made for, and names never need to be unique.
 */

export const SETUP_CODE_TTL_S = 15 * 60;
export const SETUP_MAX_ATTEMPTS = 5;
export const SETUP_MAX_SENDS = 3;
export const SETUPS_PER_DAY = 5;
/** login keeps organization names to 60 characters. */
const LOGIN_NAME_MAX = 60;
const LOGIN_MARK = ' · HR';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
// Control characters, invisible and direction marks, and angle brackets, as login refuses them.
const UNSAFE_NAME = new RegExp(
  // eslint-disable-next-line no-control-regex
  '[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069<>]',
);
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export interface SetupInput {
  name: string;
  slug: string;
  email: string;
}

/** Name, careers address and email; the same rules login applies to names, checked early. */
export function validateSetupInput(
  raw: Record<string, unknown>,
): { ok: true; data: SetupInput } | { ok: false; error: string } {
  const name =
    typeof raw.name === 'string' ? raw.name.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  if (name.length < 2 || name.length > LOGIN_NAME_MAX - LOGIN_MARK.length) {
    return { ok: false, error: 'invalid_name' };
  }
  if (UNSAFE_NAME.test(name)) {
    return { ok: false, error: 'invalid_name' };
  }
  if (/:\/\/|www\.|\.(com|net|org|io|cc|app|dev|xyz|info|link|me)\b/i.test(name)) {
    return { ok: false, error: 'name_looks_like_address' };
  }
  const slug = typeof raw.slug === 'string' ? raw.slug.trim().toLowerCase() : '';
  if (!SLUG_RE.test(slug) || slug.length < 2) return { ok: false, error: 'invalid_slug' };
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_RE.test(email)) return { ok: false, error: 'invalid_email' };
  return { ok: true, data: { name, slug, email } };
}

/** The organization's name in login: the name with HR's mark. */
export function loginOrgName(name: string): string {
  return `${name}${LOGIN_MARK}`;
}

/** An address shown back to its owner without spelling it out: "fe•••@2earl.com". */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}${'•'.repeat(Math.max(1, Math.min(3, local.length - 2)))}@${domain}`;
}

/** A six-digit code from random bytes (the caller supplies them; no randomness here). */
export function codeFromBytes(bytes: Uint8Array): string {
  let n = 0;
  for (const b of bytes.slice(0, 4)) n = (n * 256 + b) % 1_000_000_007;
  return String(n % 1_000_000).padStart(6, '0');
}
