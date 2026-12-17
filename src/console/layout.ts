import { escHtml, themeToggleHtml } from '../brand';
import type { Lang, WorkspaceText } from '../i18n';

/** HTML pieces of the console's workspace (styles in `workspace-css.ts`). */

export type Section =
  'today' | 'me' | 'jobs' | 'people' | 'leave' | 'payroll' | 'report' | 'settings' | 'audit';

export interface ShellInput {
  lang: Lang;
  ws: WorkspaceText;
  brandName: string;
  org: { name: string; slug: string };
  current: Section;
  allowed: ReadonlySet<Section>;
  /** Small counts beside a section (things waiting). */
  counts?: Partial<Record<Section, number>>;
  changeOrgLabel: string;
  signOut: { label: string; redirect: string; error: string };
  userLabel: string;
  crumb: string;
}

const GROUPS: readonly { key: 'me' | 'org' | 'admin'; items: readonly Section[] }[] = [
  { key: 'me', items: ['today', 'me'] },
  { key: 'org', items: ['jobs', 'people', 'leave', 'payroll'] },
  { key: 'admin', items: ['report', 'settings', 'audit'] },
];

export const sectionHref = (s: Section, lang: Lang, extra = '') =>
  `/app?tab=${s}${extra}${lang === 'en' ? '&lang=en' : ''}`;

function navGroups(i: ShellInput): string {
  return GROUPS.map((g) => {
    const items = g.items.filter((s) => i.allowed.has(s));
    if (!items.length) return '';
    return `<div class="nav-group"><span>${escHtml(i.ws.groups[g.key])}</span>${items
      .map((s) => {
        const n = i.counts?.[s] ?? 0;
        return `<a class="nav-link" href="${sectionHref(s, i.lang)}"${s === i.current ? ' aria-current="page"' : ''}><span>${escHtml(i.ws.nav[s])}</span>${n > 0 ? `<span class="nav-count">${n}</span>` : ''}</a>`;
      })
      .join('')}</div>`;
  }).join('');
}

/** The rail (desktop), a menu (phone), the top bar and the content column. */
export function shell(i: ShellInput, content: string): string {
  const other = i.lang === 'en' ? 'tr' : 'en';
  const signOut = `<form data-api="/auth/logout" data-redirect="${escHtml(i.signOut.redirect)}" data-error="${escHtml(i.signOut.error)}" style="display:inline"><button class="linklike" type="submit">${escHtml(i.signOut.label)}</button><span role="status"></span></form>`;
  const mark = '<span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
  const orgChip = `<div class="org-chip"><strong>${escHtml(i.org.name)}</strong><a href="/app/org">${escHtml(i.changeOrgLabel)}</a> · <a href="/careers/${escHtml(i.org.slug)}">${escHtml(i.ws.careersPage)}</a></div>`;
  return `<a class="skip" href="#main">${escHtml(i.ws.skip)}</a><div class="shell">
  <nav class="rail" aria-label="${escHtml(i.brandName)}">
    <a class="brand" href="/">${mark}${escHtml(i.brandName)}</a>
    ${orgChip}
    ${navGroups(i)}
    <div class="rail-foot"><span class="muted">${escHtml(i.ws.signedInAs)}: <strong>${escHtml(i.userLabel)}</strong></span>${signOut}</div>
  </nav>
  <div class="main">
    <details class="mobile-menu"><summary><span class="brand">${mark} ${escHtml(i.brandName)}</span><span>${escHtml(i.ws.menu)}</span></summary>
      ${orgChip}${navGroups(i)}<p>${signOut}</p></details>
    <div class="appbar"><span class="crumbs">${escHtml(i.org.name)} / <strong>${escHtml(i.crumb)}</strong></span>
      <span class="appbar-tools">${themeToggleHtml(i.lang)}<a href="/app?tab=${i.current}&lang=${other}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : 'Türkçe'}</a></span></div>
    <main class="content" id="main">${content}</main>
  </div>
</div>`;
}

export function pageHead(title: string, lede = '', actions = ''): string {
  return `<header class="page-head"><div><h1>${escHtml(title)}</h1>${lede ? `<p>${escHtml(lede)}</p>` : ''}</div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</header>`;
}

export interface Stat {
  label: string;
  value: number | string;
  note?: string | undefined;
  tone?: 'late' | 'wait' | 'good' | undefined;
  href?: string | undefined;
}

export function stats(items: readonly Stat[]): string {
  return `<div class="stats">${items
    .map((s) => {
      const cls = `stat${s.tone ? ` ${s.tone}` : ''}${s.value === 0 ? ' zero' : ''}`;
      const inner = `<div class="label">${escHtml(s.label)}</div><div class="value">${escHtml(String(s.value))}</div>${s.note ? `<div class="note">${escHtml(s.note)}</div>` : ''}`;
      return s.href
        ? `<a class="${cls}" href="${escHtml(s.href)}">${inner}</a>`
        : `<div class="${cls}">${inner}</div>`;
    })
    .join('')}</div>`;
}

export function panel(
  title: string,
  body: string,
  options: {
    count?: number;
    tools?: string;
    foot?: string;
    current?: boolean;
    flush?: boolean;
  } = {},
): string {
  return `<section class="panel${options.current ? ' current' : ''}"><div class="panel-head"><h2>${escHtml(title)}${options.count !== undefined ? `<span class="count">${options.count}</span>` : ''}</h2>${options.tools ?? ''}</div>${options.flush ? body : `<div class="panel-body">${body}</div>`}${options.foot ? `<div class="panel-foot">${options.foot}</div>` : ''}</section>`;
}

export interface Row {
  icon: string;
  tone?: 'late' | 'wait' | 'info' | 'good' | undefined;
  title: string;
  href?: string | undefined;
  note?: string | undefined;
  end?: string | undefined;
}

export function rows(items: readonly Row[], empty: string): string {
  if (!items.length) return `<div class="panel-body"><p class="muted">${escHtml(empty)}</p></div>`;
  return `<ul class="rows">${items
    .map(
      (r) =>
        `<li><span class="ico${r.tone ? ` ${r.tone}` : ''}" aria-hidden="true">${escHtml(r.icon)}</span><div class="what">${r.href ? `<a href="${escHtml(r.href)}">${escHtml(r.title)}</a>` : `<strong>${escHtml(r.title)}</strong>`}${r.note ? `<small>${escHtml(r.note)}</small>` : ''}</div>${r.end ? `<span class="end">${r.end}</span>` : ''}</li>`,
    )
    .join('')}</ul>`;
}

export function status(word: string, tone?: 'good' | 'wait' | 'late' | 'info'): string {
  return `<span class="status${tone ? ` ${tone}` : ''}">${escHtml(word)}</span>`;
}

/**
 * HR's signature element: both sides of a mutual promise at once. `null` means that side has not
 * spoken yet.
 */
export function promisePair(
  ws: WorkspaceText,
  org: boolean | null,
  person: boolean | null,
  words: { kept: string; owed: string; missed: string },
): string {
  const side = (who: string, v: boolean | null) =>
    `<span class="${v === null ? 'owed' : v ? 'kept' : 'missed'}">${escHtml(who)}: ${escHtml(v === null ? words.owed : v ? words.kept : words.missed)}</span>`;
  return `<span class="promise-pair">${side(ws.promiseOrg, org)}${side(ws.promisePerson, person)}</span>`;
}
