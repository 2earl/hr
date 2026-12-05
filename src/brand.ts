import { type Lang, t, uiMessages } from './i18n';
import { WORKSPACE_CSS } from './console/workspace-css';
import { PAGE_CSS } from './web/assets';

/**
 * Shared 2earl Design System tokens:
 * - Readex Pro display font
 * - Light / dark WCAG AA tokens
 * - 4-facet brand band (#ed1c24, #f15a24, #f7931e, #fbb03b)
 */
export const BRAND_CSS = `
@font-face {
  font-family: 'Readex Pro';
  src: url('/assets/readex-pro-latin.woff2') format('woff2');
  font-weight: 300 700;
  font-style: normal;
  font-display: swap;
}

:root {
  --red: #ed1c24;
  --vermilion: #f15a24;
  --orange: #f7931e;
  --amber: #fbb03b;
  --band: 0.375rem;
  --display: 'Readex Pro', system-ui, -apple-system, 'Segoe UI', sans-serif;

  --bg: #f7f7f8;
  --surface: #ffffff;
  --surface-2: #efeef1;
  --fg: #1c1b1f;
  --muted: #5c5a60;
  --rule: #e2e1e5;
  --field: #8f8c95;
  --link: #b23a0c;
  --focus: #b23a0c;
  --action: #f15a24;
  --action-hover: #f7931e;
  --action-fg: #1c1b1f;
  --good: #1a7048;
  --wait: #8a5200;
  --alert: #c8141b;
  --info: #1f5fa8;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #141315;
    --surface: #1c1b1f;
    --surface-2: #232126;
    --fg: #f2f1f3;
    --muted: #a19fa6;
    --rule: #2c2a2f;
    --field: #6f6c75;
    --link: #fbb03b;
    --focus: #fbb03b;
    --action: #f15a24;
    --action-hover: #f7931e;
    --action-fg: #1c1b1f;
    --good: #5fcf9a;
    --wait: #fbb03b;
    --alert: #ff7a6b;
    --info: #8ab8f0;
  }
}

* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  background: var(--bg);
  color: var(--fg);
  line-height: 1.55;
}
body::before {
  content: '';
  display: block;
  height: var(--band);
  background: linear-gradient(
    90deg,
    var(--red) 0 25%,
    var(--vermilion) 25% 50%,
    var(--orange) 50% 75%,
    var(--amber) 75%
  );
}
h1, h2, h3, .display { font-family: var(--display); letter-spacing: -0.02em; }
a { color: var(--link); }
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.wrap { max-width: 56rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
.card {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 0.75rem;
  padding: 1.5rem;
  margin-bottom: 1rem;
}
.btn {
  display: inline-block;
  font-family: var(--display);
  font-weight: 600;
  background: var(--action);
  color: var(--action-fg);
  border: none;
  border-radius: 0.5rem;
  padding: 0.65rem 1.15rem;
  text-decoration: none;
  cursor: pointer;
}
.btn:hover { background: var(--action-hover); }
.muted { color: var(--muted); font-size: 0.92rem; }
.badge {
  display: inline-block;
  font-size: 0.8rem;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: var(--surface-2);
  border: 1px solid var(--rule);
}
footer { margin-top: 3rem; padding-top: 1.25rem; border-top: 1px solid var(--rule); }
`;

export function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PageOptions {
  /** Load `/assets/forms.js` for `<form data-api>` forms. */
  forms?: boolean;
  /** The console session's CSRF token, sent by `forms.js` as `x-csrf-token`. */
  csrf?: string;
  /** The page's description for search engines and link previews. */
  description?: string;
  /** The body is a full-width layout of its own (the console's workspace), not a column. */
  workspace?: boolean;
  /** Extra head markup built by the caller with escaped values (link previews, JSON-LD). */
  head?: string;
  /** The page's address, for link previews and search engines. */
  canonical?: string;
}

export function renderPage(
  lang: Lang,
  title: string,
  bodyHtml: string,
  options: PageOptions = {},
): string {
  const dict = t(lang);
  const head = [
    options.description
      ? `<meta name="description" content="${escHtml(options.description)}" />`
      : '',
    options.csrf ? `<meta name="csrf-token" content="${escHtml(options.csrf)}" />` : '',
    options.canonical ? `<link rel="canonical" href="${escHtml(options.canonical)}" />` : '',
    options.head ?? '',
  ]
    .filter(Boolean)
    .join('\n  ');
  // The messages forms.js shows, as data (a JSON block is not run, so CSP keeps script-src 'self').
  const ui = JSON.stringify(uiMessages(lang)).replace(/</g, '\\u003c');
  const script =
    options.forms || options.csrf
      ? `\n  <script type="application/json" id="hr-ui">${ui}</script>\n  <script src="/assets/forms.js" defer></script>\n  <div class="toast" role="status" aria-live="polite" hidden></div>`
      : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(title)} — ${escHtml(dict.brandName)}</title>
  ${head}
  <style>${BRAND_CSS}${PAGE_CSS}${options.workspace ? WORKSPACE_CSS : ''}</style>
</head>
<body${options.workspace ? ' class="workspace"' : ''}>
  ${
    options.workspace
      ? bodyHtml
      : `<main class="wrap">
    ${bodyHtml}
    <footer class="muted">${escHtml(dict.euHostedNotice)} · <a href="/privacy${lang === 'en' ? '?lang=en' : ''}">${escHtml(dict.privacyLink)}</a></footer>
  </main>`
  }${script}
</body>
</html>`;
}
