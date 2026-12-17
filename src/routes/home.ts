import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { BRAND_MARK_HTML, escHtml, publicTopbar, renderPage } from '../brand';
import type { AppEnv } from '../http';
import { demoText, homeText, privacyText, t, termsText } from '../i18n';
import { resolveLang } from '../lang';
import { plainTextHtml } from '../web/text';

/** Public product pages: home (`/`), live demo (`/demo`), privacy (`/privacy`), and terms (`/terms`). */
export const homeRoutes = new Hono<AppEnv>();

const FEATURE_ICONS: readonly string[] = [
  // Meet First recruiting (users/conversation)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  // Candidate care (clock/reply)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  // Firasah (compass/eye)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  // Amanah covenants (handshake/file-check)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="m9 15 2 2 4-4"/></svg>',
  // Naseehah (message heart/growth)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  // Fair leave (calendar)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  // Payroll (receipt/ledger)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  // Audit chain & SSO (shield)
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
];

const hreflangLinks = (origin: string, path: string) =>
  [
    `<link rel="alternate" hreflang="tr" href="${escHtml(`${origin}${path}?lang=tr`)}" />`,
    `<link rel="alternate" hreflang="en" href="${escHtml(`${origin}${path}?lang=en`)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escHtml(`${origin}${path}`)}" />`,
  ].join('\n  ');

homeRoutes.get('/', async (c) => {
  const lang = await resolveLang(c, null);
  const home = homeText(lang);
  const langQuery = lang === 'en' ? '?lang=en' : '';
  // Someone with a console session goes back to it rather than through sign-in again.
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const primary = signedIn
    ? `<a class="btn" href="/app${langQuery}">${escHtml(home.openConsole)}</a>`
    : `<a class="btn" href="/auth/login">${escHtml(home.start)}</a>`;

  const previewHtml = `<aside class="preview-card" aria-label="${escHtml(home.previewLabel)}">
      <div class="preview-chrome">
        <span class="preview-chrome-left">${BRAND_MARK_HTML}<span>${escHtml(home.previewOrg)}</span></span>
        <span class="preview-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>
      <div class="preview-tabs">
        ${home.previewTabs
          .map(
            (_, idx) =>
              `<input class="pt-radio" type="radio" name="hr-preview" id="pt-${idx}"${idx === 0 ? ' checked' : ''} />`,
          )
          .join('')}
        <div class="pt-bar" role="tablist" aria-label="${escHtml(home.previewLabel)}">
          ${home.previewTabs
            .map(
              (tab, idx) => `<label class="pt-tab" for="pt-${idx}">${escHtml(tab.label)}</label>`,
            )
            .join('')}
        </div>
        ${home.previewTabs
          .map(
            (tab, idx) => `<div class="pt-panel" data-pt="${idx}">
            <div class="pt-head">
              <strong>${escHtml(tab.heading)}</strong>
              <span class="badge">${escHtml(tab.badge)}</span>
            </div>
            <ul class="pt-rows">${tab.rows
              .map(
                (r) => `<li class="pt-row">
                  <div class="pt-row-main">
                    <span class="pt-row-title">${escHtml(r.title)}</span>
                    <span class="pt-row-meta">${escHtml(r.meta)}</span>
                  </div>
                  <span class="pt-pill ${r.tone}">${escHtml(r.status)}</span>
                </li>`,
              )
              .join('')}</ul>
            <div class="pt-foot">
              <span class="pt-promise"><span>${escHtml(tab.promiseOrg)}</span><span>${escHtml(tab.promisePerson)}</span></span>
              <p class="pt-caption">${escHtml(tab.foot)}</p>
            </div>
          </div>`,
          )
          .join('')}
      </div>
    </aside>`;

  const promiseCards = home.promises
    .map(
      (i) =>
        `<article class="card promise"><h3>${escHtml(i.title)}</h3><p class="muted">${escHtml(i.body)}</p></article>`,
    )
    .join('');

  const featureCards = home.features
    .map(
      (i, idx) =>
        `<article class="card feature-card"><span class="feature-ico">${FEATURE_ICONS[idx % FEATURE_ICONS.length]}</span><h3>${escHtml(i.title)}</h3><p class="muted">${escHtml(i.body)}</p></article>`,
    )
    .join('');

  const glossaryCards = home.glossary
    .map(
      (g) =>
        `<article class="card glossary-card"><h3>${escHtml(g.term)}</h3><span class="glossary-meaning">${escHtml(g.meaning)}</span><p class="muted">${escHtml(g.workflow)}</p></article>`,
    )
    .join('');

  const body = `
    ${publicTopbar(lang, { signedIn, switchLangHref: home.switchLangHref, current: 'home' })}
    <header class="hero">
      <div class="hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">${escHtml(home.heroEyebrow)}</p>
          <h1>${escHtml(home.heroTitle)}</h1>
          <p class="lead">${escHtml(home.heroLead)}</p>
          <div class="actions">
            ${primary}
            <a class="btn-quiet" href="/demo${langQuery}">${escHtml(home.tryDemo)}</a>
            <a class="topbar-link" href="#how">${escHtml(home.seeHow)}</a>
          </div>
        </div>
        ${previewHtml}
      </div>
    </header>
    <section class="block" aria-labelledby="promises">
      <h2 id="promises">${escHtml(home.promisesTitle)}</h2>
      <div class="grid four">${promiseCards}</div>
    </section>
    <section class="block" aria-labelledby="features">
      <h2 id="features">${escHtml(home.featuresTitle)}</h2>
      <div class="grid">${featureCards}</div>
    </section>
    <section class="block" aria-labelledby="glossary">
      <h2 id="glossary">${escHtml(home.glossaryTitle)}</h2>
      <p class="section-lead">${escHtml(home.glossaryLead)}</p>
      <div class="grid four">${glossaryCards}</div>
    </section>
    <section class="block" aria-labelledby="how">
      <h2 id="how">${escHtml(home.stepsTitle)}</h2>
      <ol class="steps">${home.steps
        .map((s) => `<li><h3>${escHtml(s.title)}</h3><p class="muted">${escHtml(s.body)}</p></li>`)
        .join('')}</ol>
      <div class="actions">${primary}<a class="btn-quiet" href="/demo${langQuery}">${escHtml(home.tryDemo)}</a></div>
    </section>
    <section class="block" aria-labelledby="access">
      <div class="access-card">
        <h2 id="access" style="margin-top:0">${escHtml(home.accessTitle)}</h2>
        <p class="muted" style="max-width:44rem">${escHtml(home.accessBody)}</p>
        <ul class="access-list">${home.accessPoints.map((pt) => `<li>${escHtml(pt)}</li>`).join('')}</ul>
      </div>
    </section>
    <section class="block grid two">
      <article class="card"><h2>${escHtml(home.forPeopleTitle)}</h2><p class="muted">${escHtml(home.forPeopleBody)}</p></article>
      <article class="card"><h2>${escHtml(home.contactTitle)}</h2><p class="muted">${escHtml(home.contactBody)}</p>
        <p><!--email_off--><a href="mailto:${home.contactEmail}">${escHtml(home.contactEmail)}</a><!--/email_off--></p></article>
    </section>`;

  c.header('content-language', lang);
  return c.html(
    renderPage(lang, home.heroTitle, body, {
      description: home.metaDescription,
      canonical: `${c.env.ORIGIN}/`,
      wide: true,
      head: hreflangLinks(c.env.ORIGIN, '/'),
    }),
  );
});

/** Read-only interactive careers board preview (`/demo`). */
homeRoutes.get('/demo', async (c) => {
  const lang = await resolveLang(c, null);
  const dict = t(lang);
  const demo = demoText(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const langQuery = lang === 'en' ? '?lang=en' : '';
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const words = dict as unknown as Record<string, string>;
  const departments = [...new Set(demo.roles.map((r) => r.department))];
  const chosen = c.req.query('department');
  const list = chosen ? demo.roles.filter((r) => r.department === chosen) : demo.roles;
  const deptHref = (d?: string) => {
    const params = new URLSearchParams();
    if (d) params.set('department', d);
    if (lang === 'en') params.set('lang', 'en');
    const qs = params.toString();
    return qs ? `/demo?${qs}` : '/demo';
  };
  const filters = `<nav class="actions" aria-label="${escHtml(dict.allDepartments)}" style="margin:0 0 1.5rem">
      <a class="${chosen ? 'btn-quiet' : 'btn'}" href="${deptHref()}"${chosen ? '' : ' aria-current="page"'}>${escHtml(dict.allDepartments)}</a>
      ${departments.map((d) => `<a class="${d === chosen ? 'btn' : 'btn-quiet'}" href="${deptHref(d)}"${d === chosen ? ' aria-current="page"' : ''}>${escHtml(d)}</a>`).join('')}
    </nav>`;
  const trackLine = `${dict.trackRecord(demo.trackPercent, demo.slaDays, demo.trackSettled, demo.trackWindow)} ${dict.trackRecordMedian(demo.trackMedian)}`;
  const body = `
    ${publicTopbar(lang, { signedIn, switchLangHref: `/demo?lang=${other}`, current: 'demo' })}
    <div class="demo-banner">
      <p>${escHtml(demo.banner)}</p>
      <a class="btn" href="${signedIn ? `/app${langQuery}` : '/auth/login'}">${escHtml(demo.bannerCta)}</a>
    </div>
    <header class="hero" style="padding-top:1.25rem">
      <p class="muted">${escHtml(dict.rolesCount(demo.roles.length))}</p>
      <h1>${escHtml(demo.orgName)} — ${escHtml(dict.careersTitle)}</h1>
      <p class="lead">${escHtml(demo.subtitle)}</p>
      <p class="notice">${escHtml(dict.responseWithin(demo.slaDays))}</p>
      <p class="muted">${escHtml(trackLine)}</p>
    </header>
    ${filters}
    <div class="grid">${list
      .map(
        (r) => `<article class="card">
          <h2 style="margin-top:0;font-size:1.2rem"><a href="/demo/${encodeURIComponent(r.slug)}${langQuery}">${escHtml(r.title)}</a></h2>
          <p class="muted">
            <span class="badge">${escHtml(r.department)}</span>
            <span class="badge">${escHtml(r.location)}</span>
            <span class="badge">${escHtml(words[r.remote] ?? r.remote)}</span>
            <span class="badge">${escHtml(words[r.employment] ?? r.employment)}</span>
          </p>
          <p class="muted">${escHtml(r.summary)}</p>
          <p><a class="btn-quiet" href="/demo/${encodeURIComponent(r.slug)}${langQuery}">${escHtml(dict.applyNow)}</a></p>
        </article>`,
      )
      .join('')}</div>`;
  c.header('content-language', lang);
  return c.html(
    renderPage(lang, `${demo.orgName} — ${dict.careersTitle}`, body, {
      description: demo.banner,
      canonical: `${c.env.ORIGIN}/demo`,
      head: hreflangLinks(c.env.ORIGIN, '/demo'),
    }),
  );
});

/** Read-only interactive Meet First role detail preview (`/demo/:slug`). */
homeRoutes.get('/demo/:slug', async (c) => {
  const lang = await resolveLang(c, null);
  const dict = t(lang);
  const demo = demoText(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const langQuery = lang === 'en' ? '?lang=en' : '';
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const slug = c.req.param('slug');
  const role = demo.roles.find((r) => r.slug === slug) ?? demo.roles[0];
  if (!role) return c.redirect('/demo', 302);
  const words = dict as unknown as Record<string, string>;
  const trackLine = `${dict.trackRecord(demo.trackPercent, demo.slaDays, demo.trackSettled, demo.trackWindow)} ${dict.trackRecordMedian(demo.trackMedian)}`;
  const body = `
    ${publicTopbar(lang, { signedIn, switchLangHref: `/demo?lang=${other}`, current: 'demo' })}
    <div class="demo-banner">
      <p>${escHtml(demo.banner)}</p>
      <a class="btn" href="${signedIn ? `/app${langQuery}` : '/auth/login'}">${escHtml(demo.bannerCta)}</a>
    </div>
    <p style="margin-top:1.25rem"><a href="/demo${langQuery}">${escHtml(dict.backToRoles)}</a></p>
    <header style="margin:1rem 0 1.5rem">
      <p class="muted">${escHtml(demo.orgName)}</p>
      <h1 style="margin:0.2rem 0 0.6rem">${escHtml(role.title)}</h1>
      <p class="muted">
        <span class="badge">${escHtml(role.department)}</span>
        <span class="badge">${escHtml(role.location)}</span>
        <span class="badge">${escHtml(words[role.remote] ?? role.remote)}</span>
        <span class="badge">${escHtml(words[role.employment] ?? role.employment)}</span>
      </p>
    </header>
    <section class="card">
      <h2 style="margin-top:0;font-size:1.15rem">${escHtml(dict.aboutRole)}</h2>
      ${plainTextHtml(role.description)}
      <h3>${escHtml(dict.requirementsHeading)}</h3>
      ${plainTextHtml(role.requirements)}
    </section>
    <section class="card" id="apply">
      <h2 style="margin-top:0;font-size:1.15rem">${escHtml(dict.applyHeading)}</h2>
      <p class="notice">${escHtml(dict.responseWithin(demo.slaDays))}</p>
      <p class="muted">${escHtml(trackLine)}</p>
      <p class="muted">${escHtml(demo.sampleFormNotice)}</p>
      <fieldset disabled style="border:none;padding:0;margin:1rem 0 0;opacity:0.85">
        <div class="row">
          <label class="field"><span>${escHtml(dict.fullName)}</span><input type="text" placeholder="Ayşe Kaya" /></label>
          <label class="field"><span>${escHtml(dict.email)}</span><input type="email" placeholder="ayse@example.com" /></label>
        </div>
        <label class="field"><span>${escHtml(dict.meetFirstHeading)} — ${escHtml(role.valuesPrompt)}</span>
          <textarea rows="4"></textarea></label>
        <label class="check"><input type="checkbox" /> <span>${escHtml(dict.consentLabel)}</span></label>
        <button class="btn" type="button" disabled>${escHtml(dict.submitApplication)}</button>
      </fieldset>
    </section>`;
  c.header('content-language', lang);
  return c.html(
    renderPage(lang, `${role.title} — ${demo.orgName}`, body, {
      description: role.summary,
      canonical: `${c.env.ORIGIN}/demo/${encodeURIComponent(role.slug)}`,
    }),
  );
});

/** The privacy notice (KVKK aydınlatma metni, GDPR Art. 13–14). */
homeRoutes.get('/privacy', async (c) => {
  const lang = await resolveLang(c, null);
  const p = privacyText(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const body = `
    ${publicTopbar(lang, { signedIn, switchLangHref: `/privacy?lang=${other}`, current: 'privacy' })}
    <header style="margin:1.75rem 0 1.5rem">
      <h1 style="margin:0 0 0.35rem">${escHtml(p.title)}</h1>
      <p class="muted" style="margin:0">${escHtml(p.updated)}</p>
    </header>
    ${p.sections
      .map(
        (s) =>
          `<section class="card"><h2 style="margin-top:0;font-size:1.15rem">${escHtml(s.heading)}</h2>${s.paragraphs.map((x) => `<p>${escHtml(x)}</p>`).join('')}</section>`,
      )
      .join('')}`;
  c.header('content-language', lang);
  return c.html(
    renderPage(lang, p.title, body, {
      canonical: `${c.env.ORIGIN}/privacy`,
      head: hreflangLinks(c.env.ORIGIN, '/privacy'),
    }),
  );
});

/** Terms of service (`/terms`), matching login.2earl.com's policy parity. */
homeRoutes.get('/terms', async (c) => {
  const lang = await resolveLang(c, null);
  const trm = termsText(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const body = `
    ${publicTopbar(lang, { signedIn, switchLangHref: `/terms?lang=${other}`, current: 'terms' })}
    <header style="margin:1.75rem 0 1.5rem">
      <h1 style="margin:0 0 0.35rem">${escHtml(trm.title)}</h1>
      <p class="muted" style="margin:0">${escHtml(trm.updated)}</p>
    </header>
    ${trm.sections
      .map(
        (s) =>
          `<section class="card"><h2 style="margin-top:0;font-size:1.15rem">${escHtml(s.heading)}</h2>${s.paragraphs.map((x) => `<p>${escHtml(x)}</p>`).join('')}</section>`,
      )
      .join('')}`;
  c.header('content-language', lang);
  return c.html(
    renderPage(lang, trm.title, body, {
      canonical: `${c.env.ORIGIN}/terms`,
      head: hreflangLinks(c.env.ORIGIN, '/terms'),
    }),
  );
});
