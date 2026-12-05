import { escHtml } from '../brand';
import type { Lang } from '../i18n';

/** Form and value helpers for console pages. Every form posts to an API that decides again. */

export interface FormSpec {
  api: string;
  submit: string;
  error: string;
  inner?: string;
  method?: 'POST' | 'PATCH' | 'DELETE';
  extra?: Record<string, string | boolean | number>;
  bool?: string;
  number?: string;
  quiet?: boolean;
  /** An act that can't be undone: outlined in alert, and asked again before sending. */
  danger?: boolean;
  /** Asked before sending (for acts that close something). */
  confirm?: string;
  /** Page to open after success instead of reloading. */
  redirect?: string;
  /** Shown in place of the form after success (no reload). */
  success?: string;
  /** With `success`: label of a read-only field showing a one-time link from the response. */
  reveal?: string;
  /** With `reveal`: text of a webcal:// link to the same address. */
  revealOpen?: string;
}

/** A `<form data-api>` handled by `/assets/forms.js`. */
export function apiForm(f: FormSpec): string {
  const attrs = [
    `data-api="${escHtml(f.api)}"`,
    `data-error="${escHtml(f.error)}"`,
    f.method && f.method !== 'POST' ? `data-method="${f.method}"` : '',
    f.extra ? `data-extra="${escHtml(JSON.stringify(f.extra))}"` : '',
    f.bool ? `data-bool="${f.bool}"` : '',
    f.number ? `data-number="${f.number}"` : '',
    f.confirm ? `data-confirm="${escHtml(f.confirm)}"` : '',
    f.redirect ? `data-redirect="${escHtml(f.redirect)}"` : '',
    f.success ? `data-success="${escHtml(f.success)}"` : '',
    f.reveal ? `data-reveal="${escHtml(f.reveal)}"` : '',
    f.revealOpen ? `data-reveal-open="${escHtml(f.revealOpen)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const cls = f.danger ? 'btn-danger' : f.quiet ? 'btn-quiet' : 'btn';
  return `<form ${attrs}>${f.inner ?? ''}<button class="${cls}" type="submit">${escHtml(f.submit)}</button><p role="status" aria-live="polite"></p></form>`;
}

export const input = (
  name: string,
  labelText: string,
  type = 'text',
  extra = 'required',
  hint = '',
): string =>
  `<label class="field"><span>${escHtml(labelText)}</span><input type="${type}" name="${name}" ${extra} />${hint ? `<small class="muted">${escHtml(hint)}</small>` : ''}</label>`;

export const select = (name: string, labelText: string, options: [string, string][]): string =>
  `<label class="field"><span>${escHtml(labelText)}</span><select name="${name}" required>${options
    .map(([v, l]) => `<option value="${escHtml(v)}">${escHtml(l)}</option>`)
    .join('')}</select></label>`;

export const selectWith = (
  name: string,
  labelText: string,
  options: [string, string][],
  selected: string,
): string =>
  `<label class="field"><span>${escHtml(labelText)}</span><select name="${name}">${options
    .map(
      ([v, l]) =>
        `<option value="${escHtml(v)}"${v === selected ? ' selected' : ''}>${escHtml(l)}</option>`,
    )
    .join('')}</select></label>`;

export const textarea = (name: string, labelText: string, rows = 3) =>
  `<label class="field"><span>${escHtml(labelText)}</span><textarea name="${name}" rows="${rows}" maxlength="3000"></textarea></label>`;

export const field = (title: string, value: string) =>
  value ? `<p><strong>${escHtml(title)}</strong><br />${escHtml(value)}</p>` : '';

export const day = (unixSeconds: number | null | undefined) =>
  unixSeconds ? new Date(unixSeconds * 1000).toISOString().slice(0, 10) : '';

export const money = (minor: number, currency: string, lang: Lang) =>
  new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'tr-TR', {
    style: 'currency',
    currency,
  }).format(minor / 100);

/** A date as people read it ("5 Ara 2026" / "5 Dec 2026"), from unix seconds or `YYYY-MM-DD`. */
export function dateText(lang: Lang, v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  const d = typeof v === 'number' ? new Date(v * 1000) : new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(v);
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
