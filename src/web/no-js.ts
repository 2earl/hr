import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { escHtml, renderPage } from '../brand';
import { type Lang, uiMessages } from '../i18n';
import type { AppEnv } from '../http';
import { LANG_COOKIE } from '../lang';

/**
 * Forms that work without JavaScript (2earl theme, principle 8). Every `<form data-api>` the
 * pages render is also a plain `POST /form`: this module adds `action`, `method` and hidden
 * fields to the HTML on its way out, and `POST /form` turns the posted fields into the same
 * JSON request `forms.js` would send, asks the API, and answers with a redirect and a note — or,
 * for answers worth reading (a status link, a calendar link, an AI draft), a page.
 */

const FLASH = 'hr_flash';
const API_PATH = /^\/(?:v1\/[A-Za-z0-9._~%:/-]+|auth\/logout)$/;
const UNSAFE_METHODS = new Set(['POST', 'PATCH', 'DELETE', 'PUT']);

const hidden = (name: string, value: string) =>
  `<input type="hidden" name="${name}" value="${value}" />`;

/** The value of an attribute in a tag's (already escaped) attribute text. */
const attr = (attrs: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(attrs);
  return m ? (m[1] ?? '') : null;
};

/** Rewrites one page's API forms so they also post without the script. */
export function withNoJsForms(html: string, back: string): string {
  const csrf = /<meta name="csrf-token" content="([^"]*)"/.exec(html)?.[1] ?? '';
  return html.replace(
    /<form data-api="([^"]*)"([^>]*)>([\s\S]*?)<\/form>/g,
    (_all, api: string, attrs: string, inner: string) => {
      if (/\saction="/.test(attrs)) return _all;
      const fields = [hidden('_api', api), hidden('_back', escHtml(back))];
      if (csrf) fields.push(hidden('_csrf', csrf));
      for (const [data, name] of [
        ['data-method', '_method'],
        ['data-extra', '_extra'],
        ['data-bool', '_bool'],
        ['data-number', '_number'],
        ['data-confirm', '_confirm'],
        ['data-redirect', '_redirect'],
        ['data-success', '_success'],
      ] as const) {
        const v = attr(attrs, data);
        if (v !== null) fields.push(hidden(name, v));
      }
      const boxes = [...inner.matchAll(/type="checkbox" name="([^"]+)"/g)].map((m) => m[1]);
      if (boxes.length) fields.push(hidden('_checkboxes', boxes.join(',')));
      return `<form data-api="${api}"${attrs} method="post" action="/form">${fields.join('')}${inner}</form>`;
    },
  );
}

/** Pages: forms that post without the script, and the note left by the last `POST /form`. */
export const noJsPages: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  if (c.req.method !== 'GET') return;
  const type = c.res.headers.get('content-type') ?? '';
  if (!type.startsWith('text/html')) return;
  const flash = getCookie(c, FLASH, 'host');
  let html = await c.res.clone().text();
  if (!html.includes('data-api=') && !flash) return;
  const url = new URL(c.req.url);
  html = withNoJsForms(html, url.pathname + url.search);
  if (flash) {
    html = html.replace(
      '<div class="toast" role="status" aria-live="polite" hidden></div>',
      `<div class="toast" role="status" aria-live="polite">${escHtml(flash)}</div>`,
    );
  }
  const headers = new Headers(c.res.headers);
  headers.delete('content-length');
  c.res = new Response(html, { status: c.res.status, headers });
  if (flash) deleteCookie(c, FLASH, { path: '/', secure: true, prefix: 'host' });
};

const backPath = (value: unknown): string =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';

function langOf(c: Context<AppEnv>): Lang {
  return getCookie(c, LANG_COOKIE, 'host') === 'en' ||
    (c.req.header('accept-language') ?? '').toLowerCase().startsWith('en')
    ? 'en'
    : 'tr';
}

/** A small page for what can't be shown as a note: a link to keep, a draft to copy, a question. */
function resultPage(lang: Lang, title: string, body: string): string {
  return renderPage(lang, title, `<section class="card">${body}</section>`);
}

/**
 * `POST /form`: the script-free way through the same API. `dispatch` sends the rebuilt JSON
 * request into this Worker.
 */
export async function handleFormPost(
  c: Context<AppEnv>,
  dispatch: (request: Request) => Promise<Response>,
): Promise<Response> {
  // Forms from other sites never get through, whatever they carry.
  const origin = c.req.header('origin');
  if (origin && origin !== c.env.ORIGIN && origin !== new URL(c.req.url).origin) {
    return c.text('Forbidden', 403);
  }
  const form = await c.req.parseBody({ all: false }).catch(() => null);
  if (!form) return c.text('Bad request', 400);
  const get = (k: string): string => {
    const v = form[k];
    return typeof v === 'string' ? v : '';
  };
  const api = get('_api');
  const method = (get('_method') || 'POST').toUpperCase();
  const back = backPath(get('_back'));
  const lang = langOf(c);
  const ui = uiMessages(lang);
  if (!API_PATH.test(api) || api.includes('..') || !UNSAFE_METHODS.has(method)) {
    return c.text('Bad request', 400);
  }

  // A question first, as the script would ask it: the same fields again, plus the answer.
  const confirm = get('_confirm');
  if (confirm && get('_confirmed') !== '1') {
    const fields = Object.entries(form)
      .filter(([, v]) => typeof v === 'string')
      .map(([k, v]) => hidden(escHtml(k), escHtml(v as string)))
      .join('');
    return c.html(
      resultPage(
        lang,
        confirm,
        `<p>${escHtml(confirm)}</p><form method="post" action="/form">${fields}${hidden('_confirmed', '1')}<button class="btn" type="submit">${lang === 'en' ? 'Yes, continue' : 'Evet, devam et'}</button> <a href="${escHtml(back)}">${lang === 'en' ? 'Cancel' : 'Vazgeç'}</a></form>`,
      ),
    );
  }

  const list = (k: string) =>
    get(k)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  let body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(form)) {
    if (k.startsWith('_') || typeof v !== 'string' || v.trim() === '') continue;
    body[k] = v;
  }
  for (const name of list('_checkboxes')) body[name] = form[name] === 'on';
  for (const name of list('_bool')) if (name in body) body[name] = body[name] === 'true';
  for (const name of list('_number')) if (name in body) body[name] = Number(body[name]);
  if (get('_extra')) {
    try {
      body = { ...body, ...(JSON.parse(get('_extra')) as Record<string, unknown>) };
    } catch {
      return c.text('Bad request', 400);
    }
  }

  const headers = new Headers({ 'content-type': 'application/json' });
  for (const h of ['cookie', 'cf-connecting-ip', 'accept-language']) {
    const v = c.req.header(h);
    if (v) headers.set(h, v);
  }
  if (get('_csrf')) headers.set('x-csrf-token', get('_csrf'));
  const res = await dispatch(
    new Request(new URL(api, c.req.url), { method, headers, body: JSON.stringify(body) }),
  );
  let data: Record<string, unknown> = {};
  try {
    data = await res.clone().json<Record<string, unknown>>();
  } catch {
    /* not JSON */
  }

  const note = (text: string) => {
    setCookie(c, FLASH, text.slice(0, 600), {
      path: '/',
      secure: true,
      httpOnly: true,
      sameSite: 'Lax',
      maxAge: 60,
      prefix: 'host',
    });
  };

  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : '';
    note(ui.errors[code]?.[0] ?? ui.failed);
    return c.redirect(back, 303);
  }
  // Something to keep or read: shown on its own page.
  const keep =
    typeof data.status_url === 'string'
      ? data.status_url
      : typeof data.url === 'string'
        ? data.url
        : '';
  const success = get('_success');
  if (keep.startsWith(`${c.env.ORIGIN}/`)) {
    return c.html(
      resultPage(
        lang,
        success || ui.saved,
        `<p>${escHtml(typeof data.message === 'string' ? data.message : success || ui.saved)}</p><p><a href="${escHtml(keep)}">${escHtml(keep)}</a></p><p><a href="${escHtml(back)}">←</a></p>`,
      ),
    );
  }
  if (typeof data.text === 'string') {
    return c.html(
      resultPage(
        lang,
        ui.aiReady,
        `<p class="muted">${escHtml(ui.aiReady)}</p><textarea rows="18" style="width:100%">${escHtml(data.text)}</textarea><p><a href="${escHtml(back)}">←</a></p>`,
      ),
    );
  }
  note(typeof data.message === 'string' ? data.message : success || ui.saved);
  if (typeof data.next === 'string' && /^\/(?!\/)/.test(data.next))
    return c.redirect(data.next, 303);
  const redirect = get('_redirect');
  const allowed =
    (redirect.startsWith('/') && !redirect.startsWith('//')) ||
    redirect.startsWith(`${c.env.ORIGIN}/`) ||
    redirect.startsWith(`${c.env.LOGIN_ORIGIN}/`);
  return c.redirect(allowed ? redirect : back, 303);
}
