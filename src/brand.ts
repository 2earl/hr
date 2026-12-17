import { type Lang, t, uiMessages } from './i18n';
import { WORKSPACE_CSS } from './console/workspace-css';
import { PAGE_CSS } from './web/assets';

/**
 * Shared 2earl Design System tokens:
 * - Readex Pro display font (self-hosted)
 * - Light / dark WCAG AA tokens with modern `color-scheme` + user override support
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
  color-scheme: light dark;
  --red: #ed1c24;
  --vermilion: #f15a24;
  --orange: #f7931e;
  --amber: #fbb03b;
  --band: 0.375rem;
  --display: 'Readex Pro', system-ui, -apple-system, 'Segoe UI', sans-serif;

  --bg: #f7f6f4;
  --surface: #ffffff;
  --surface-2: #efedea;
  --fg: #1a191d;
  --muted: #59565e;
  --rule: #e3e0dc;
  --field: #8c8892;
  --link: #b23a0c;
  --focus: #b23a0c;
  --action: #f15a24;
  --action-hover: #f7931e;
  --action-fg: #1a191d;
  --good: #1a7048;
  --good-tint: #e6f3ec;
  --wait: #8a5200;
  --wait-tint: #fbf0dc;
  --alert: #c8141b;
  --alert-tint: #fbe9e9;
  --info: #1f5fa8;
  --info-tint: #e7eff8;
  --brand-tint: #fdeee7;
  --shadow-sm: 0 1px 2px rgb(26 25 29 / 5%), 0 4px 12px -6px rgb(26 25 29 / 10%);
  --shadow-md: 0 2px 6px rgb(26 25 29 / 6%), 0 16px 36px -18px rgb(26 25 29 / 20%);
}

:root:has(> head > meta[name="color-scheme"][content="dark"]) {
  color-scheme: dark;
  --bg: #121114;
  --surface: #1b1a1f;
  --surface-2: #242228;
  --fg: #f3f2f5;
  --muted: #a3a0aa;
  --rule: #2d2b32;
  --field: #716e78;
  --link: #fbb03b;
  --focus: #fbb03b;
  --action: #f15a24;
  --action-hover: #f7931e;
  --action-fg: #1a191d;
  --good: #5fcf9a;
  --good-tint: #1b2b25;
  --wait: #fbb03b;
  --wait-tint: #2f2718;
  --alert: #ff7a6b;
  --alert-tint: #33201f;
  --info: #8ab8f0;
  --info-tint: #1d2733;
  --brand-tint: #2e211c;
  --shadow-sm: 0 1px 2px rgb(0 0 0 / 35%), 0 4px 12px -6px rgb(0 0 0 / 50%);
  --shadow-md: 0 2px 8px rgb(0 0 0 / 45%), 0 20px 44px -18px rgb(0 0 0 / 75%);
}

:root:has(> head > meta[name="color-scheme"][content="light"]) {
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:has(> head > meta[name="color-scheme"][content="light"])) {
    --bg: #121114;
    --surface: #1b1a1f;
    --surface-2: #242228;
    --fg: #f3f2f5;
    --muted: #a3a0aa;
    --rule: #2d2b32;
    --field: #716e78;
    --link: #fbb03b;
    --focus: #fbb03b;
    --action: #f15a24;
    --action-hover: #f7931e;
    --action-fg: #1a191d;
    --good: #5fcf9a;
    --good-tint: #1b2b25;
    --wait: #fbb03b;
    --wait-tint: #2f2718;
    --alert: #ff7a6b;
    --alert-tint: #33201f;
    --info: #8ab8f0;
    --info-tint: #1d2733;
    --brand-tint: #2e211c;
    --shadow-sm: 0 1px 2px rgb(0 0 0 / 35%), 0 4px 12px -6px rgb(0 0 0 / 50%);
    --shadow-md: 0 2px 8px rgb(0 0 0 / 45%), 0 20px 44px -18px rgb(0 0 0 / 75%);
  }
}

/* Theme toggle label visibility driven purely by resolved color-scheme (works without JS). */
.theme-toggle .when-dark { display: none; }
:root:has(> head > meta[name="color-scheme"][content="dark"]) .theme-toggle .when-light { display: none; }
:root:has(> head > meta[name="color-scheme"][content="dark"]) .theme-toggle .when-dark { display: inline-flex; }
@media (prefers-color-scheme: dark) {
  :root:not(:has(> head > meta[name="color-scheme"][content="light"])) .theme-toggle .when-light { display: none; }
  :root:not(:has(> head > meta[name="color-scheme"][content="light"])) .theme-toggle .when-dark { display: inline-flex; }
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
body {
  margin: 0;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  background: var(--bg);
  color: var(--fg);
  line-height: 1.58;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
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
h1, h2, h3, .display {
  font-family: var(--display);
  letter-spacing: -0.025em;
  text-wrap: balance;
}
p { text-wrap: pretty; }
a { color: var(--link); text-underline-offset: 0.18em; }
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.mark {
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.42rem;
  display: grid;
  grid-template-columns: 1fr 1fr;
  overflow: hidden;
  flex: none;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 8%);
}
.mark i:nth-child(1) { background: var(--red); }
.mark i:nth-child(2) { background: var(--vermilion); }
.mark i:nth-child(3) { background: var(--orange); }
.mark i:nth-child(4) { background: var(--amber); }
.wrap { max-width: 58rem; margin: 0 auto; padding: 1.5rem 1.25rem 4rem; }
.wrap.wide { max-width: 68rem; }
.card {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 1.5rem;
  margin-bottom: 1rem;
  box-shadow: var(--shadow-sm);
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  font-family: var(--display);
  font-weight: 600;
  background: var(--action);
  color: var(--action-fg);
  border: 1px solid transparent;
  border-radius: 0.55rem;
  padding: 0.65rem 1.2rem;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 140ms ease, transform 140ms ease, box-shadow 140ms ease;
}
.btn:hover { background: var(--action-hover); }
.btn:active { transform: translateY(1px); }
.muted { color: var(--muted); font-size: 0.93rem; }
.badge {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.8rem;
  font-weight: 500;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: var(--surface-2);
  border: 1px solid var(--rule);
}
footer { margin-top: 3.5rem; padding-top: 1.5rem; border-top: 1px solid var(--rule); }
`;

export function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const BRAND_MARK_HTML =
  '<span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

/** Unified top navigation bar for all public pages (`/`, `/demo`, `/privacy`, `/terms`, `/careers/*`). */
export function publicTopbar(
  lang: Lang,
  opts: {
    signedIn?: boolean;
    switchLangHref: string;
    current?: 'home' | 'demo' | 'privacy' | 'terms' | 'careers';
  },
): string {
  const dict = t(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const langQuery = lang === 'en' ? '?lang=en' : '';
  const signInHref = opts.signedIn ? `/app${langQuery}` : '/auth/login';
  const signInLabel = opts.signedIn
    ? lang === 'en'
      ? 'Open console'
      : 'Konsola git'
    : dict.signIn;
  return `<nav class="topbar" aria-label="${escHtml(dict.brandName)}">
      <a class="brandmark" href="/${lang === 'en' ? '?lang=en' : ''}">${BRAND_MARK_HTML}<span>${escHtml(dict.brandName)}</span></a>
      <div class="topbar-links">
        <a class="topbar-link" href="/demo${langQuery}"${opts.current === 'demo' ? ' aria-current="page"' : ''}>${escHtml(dict.demoLink)}</a>
        <a class="topbar-link" href="${escHtml(opts.switchLangHref)}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : 'Türkçe'}</a>
        <a class="topbar-cta" href="${signInHref}">${escHtml(signInLabel)}</a>
      </div>
    </nav>`;
}

/** Theme toggle button (two-state: System default vs. opposite override, following Modern Web Guidance). */
export function themeToggleHtml(lang: Lang): string {
  const dict = t(lang);
  return `<button type="button" class="theme-toggle" data-theme-toggle>
      <span class="when-light"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>${escHtml(dict.themeToDark)}</span></span>
      <span class="when-dark"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg><span>${escHtml(dict.themeToLight)}</span></span>
    </button>`;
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
  /** Wider container (`68rem`) for the marketing home page. */
  wide?: boolean;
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
  const langQuery = lang === 'en' ? '?lang=en' : '?lang=tr';
  const fullTitle = `${title} — ${dict.brandName}`;
  const headParts = [
    `<meta name="color-scheme" content="light dark" />`,
    `<script src="/assets/theme.js"></script>`,
    `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
    options.description
      ? `<meta name="description" content="${escHtml(options.description)}" />`
      : '',
    options.csrf ? `<meta name="csrf-token" content="${escHtml(options.csrf)}" />` : '',
    options.canonical ? `<link rel="canonical" href="${escHtml(options.canonical)}" />` : '',
    options.canonical && !options.head?.includes('og:title')
      ? [
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="${escHtml(dict.brandName)}" />`,
          `<meta property="og:title" content="${escHtml(fullTitle)}" />`,
          options.description
            ? `<meta property="og:description" content="${escHtml(options.description)}" />`
            : '',
          `<meta property="og:url" content="${escHtml(options.canonical)}" />`,
          `<meta name="twitter:card" content="summary" />`,
        ]
          .filter(Boolean)
          .join('\n  ')
      : '',
    options.head ?? '',
  ]
    .filter(Boolean)
    .join('\n  ');
  // The messages forms.js shows, as data (a JSON block is not run, so CSP keeps script-src 'self').
  const uiObj = uiMessages(lang);
  const ui = JSON.stringify(uiObj).replace(/</g, '\\u003c');
  const confirmDialog =
    options.forms || options.csrf
      ? `\n  <dialog id="hr-confirm" class="confirm-dialog" aria-labelledby="hr-confirm-msg">
    <h1 id="hr-confirm-msg" class="confirm-title"></h1>
    <form method="dialog" class="confirm-actions">
      <button type="submit" value="cancel" class="btn-quiet" autofocus>${escHtml(uiObj.confirmCancel)}</button>
      <button type="submit" value="confirm" class="btn">${escHtml(uiObj.confirmProceed)}</button>
    </form>
  </dialog>`
      : '';
  const script =
    options.forms || options.csrf
      ? `\n  <script type="application/json" id="hr-ui">${ui}</script>\n  <script src="/assets/forms.js" defer></script>\n  <div class="toast" role="status" aria-live="polite" hidden></div>${confirmDialog}`
      : '';
  const footer = `<footer class="site-footer muted">
      <div class="footer-meta">
        <span class="footer-brand">${BRAND_MARK_HTML}<span>${escHtml(dict.brandName)}</span></span>
        <span>${escHtml(dict.euHostedNotice)}</span>
      </div>
      <div class="footer-links">
        <a href="/demo${langQuery}">${escHtml(dict.demoLink)}</a>
        <a href="/privacy${langQuery}">${escHtml(dict.privacyLink)}</a>
        <a href="/terms${langQuery}">${escHtml(dict.termsLink)}</a>
        <!--email_off--><a href="mailto:information@2earl.com">information@2earl.com</a><!--/email_off-->
        ${themeToggleHtml(lang)}
      </div>
    </footer>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(fullTitle)}</title>
  ${headParts}
  <style>${BRAND_CSS}${PAGE_CSS}${options.workspace ? WORKSPACE_CSS : ''}</style>
</head>
<body${options.workspace ? ' class="workspace"' : ''}>
  ${
    options.workspace
      ? bodyHtml
      : `<main class="wrap${options.wide ? ' wide' : ''}">
    ${bodyHtml}
    ${footer}
  </main>`
  }${script}
</body>
</html>`;
}
