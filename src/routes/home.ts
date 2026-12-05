import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { escHtml, renderPage } from '../brand';
import type { AppEnv } from '../http';
import { homeText, privacyText, t } from '../i18n';
import { resolveLang } from '../lang';

/** The public home page (WP-16): what 2earl HR is, what it promises, and how to start. */
export const homeRoutes = new Hono<AppEnv>();

homeRoutes.get('/', async (c) => {
  const lang = await resolveLang(c, null);
  const dict = t(lang);
  const home = homeText(lang);
  // Someone with a console session goes back to it rather than through sign-in again.
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const primary = signedIn
    ? `<a class="btn" href="/app${lang === 'en' ? '?lang=en' : ''}">${escHtml(home.openConsole)}</a>`
    : `<a class="btn" href="/auth/login">${escHtml(home.start)}</a>`;

  const cards = (items: readonly { title: string; body: string }[], extra = '') =>
    items
      .map(
        (i) =>
          `<article class="card${extra}"><h3>${escHtml(i.title)}</h3><p class="muted">${escHtml(i.body)}</p></article>`,
      )
      .join('');

  const body = `
    <nav class="topbar" aria-label="${escHtml(dict.brandName)}">
      <a class="brandmark" href="/">${escHtml(dict.brandName)}</a>
      <span>
        <a href="${home.switchLangHref}" hreflang="${lang === 'en' ? 'tr' : 'en'}" lang="${lang === 'en' ? 'tr' : 'en'}">${escHtml(home.switchLang)}</a>
        · <a href="${signedIn ? '/app' : '/auth/login'}">${escHtml(signedIn ? home.openConsole : dict.signIn)}</a>
      </span>
    </nav>
    <header class="hero">
      <h1>${escHtml(home.heroTitle)}</h1>
      <p class="lead">${escHtml(home.heroLead)}</p>
      <div class="actions">${primary}<a class="btn-quiet" href="#how">${escHtml(home.seeHow)}</a></div>
    </header>
    <section class="block" aria-labelledby="promises">
      <h2 id="promises">${escHtml(home.promisesTitle)}</h2>
      <div class="grid four">${cards(home.promises, ' promise')}</div>
    </section>
    <section class="block" aria-labelledby="features">
      <h2 id="features">${escHtml(home.featuresTitle)}</h2>
      <div class="grid">${cards(home.features)}</div>
    </section>
    <section class="block" aria-labelledby="how">
      <h2 id="how">${escHtml(home.stepsTitle)}</h2>
      <ol class="steps">${home.steps
        .map((s) => `<li><h3>${escHtml(s.title)}</h3><p class="muted">${escHtml(s.body)}</p></li>`)
        .join('')}</ol>
      <div class="actions">${primary}</div>
    </section>
    <section class="block grid">
      <article class="card"><h2>${escHtml(home.forPeopleTitle)}</h2><p>${escHtml(home.forPeopleBody)}</p></article>
      <article class="card"><h2>${escHtml(home.contactTitle)}</h2><p>${escHtml(home.contactBody)}</p>
        <p><a href="mailto:${home.contactEmail}">${escHtml(home.contactEmail)}</a></p></article>
    </section>`;

  c.header('content-language', lang);
  return c.html(renderPage(lang, home.heroTitle, body, { description: home.metaDescription }));
});

/** The privacy notice (KVKK aydınlatma metni, GDPR Art. 13–14). */
homeRoutes.get('/privacy', async (c) => {
  const lang = await resolveLang(c, null);
  const p = privacyText(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const body = `<p><a href="/">${escHtml(t(lang).brandName)}</a> · <a href="/privacy?lang=${other}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : 'Türkçe'}</a></p>
    <h1>${escHtml(p.title)}</h1><p class="muted">${escHtml(p.updated)}</p>
    ${p.sections
      .map(
        (s) =>
          `<section><h2>${escHtml(s.heading)}</h2>${s.paragraphs.map((x) => `<p>${escHtml(x)}</p>`).join('')}</section>`,
      )
      .join('')}`;
  return c.html(renderPage(lang, p.title, body, { canonical: `${c.env.ORIGIN}/privacy` }));
});
