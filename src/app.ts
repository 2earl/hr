import { Hono } from 'hono';
import { oidcAuth } from './auth/oidc';
import { escHtml, renderPage } from './brand';
import { type AppEnv, securityHeaders } from './http';
import { pickLang, t } from './i18n';
import { appUiRoutes } from './routes/app-ui';
import { jobRoutes } from './routes/jobs';
import { leaveRoutes } from './routes/leave';
import { meRoutes } from './routes/me';
import { orgRoutes } from './routes/org';
import { peopleRoutes } from './routes/people';
import { publicRoutes } from './routes/public';

export const app = new Hono<AppEnv>();

app.use('*', securityHeaders);

app.get('/healthz', (c) => c.json({ ok: true, service: 'hr', region: 'eu' }));

app.get('/', (c) => {
  const lang = pickLang(c.req.query('lang') ?? c.req.header('accept-language'));
  const dict = t(lang);
  return c.html(
    renderPage(
      lang,
      dict.brandName,
      `<section class="card" style="margin-top:2rem">
        <h1>${escHtml(dict.brandName)}</h1>
        <p class="muted">${escHtml(dict.tagline)}</p>
        <p style="margin-top:1.5rem">
          <a class="btn" href="/auth/login">${escHtml(dict.signIn)}</a>
        </p>
      </section>`,
    ),
  );
});

app.route('/auth', oidcAuth);
app.route('/', appUiRoutes);
app.route('/', publicRoutes);
app.route('/', jobRoutes);
app.route('/', meRoutes);
app.route('/', peopleRoutes);
app.route('/', leaveRoutes);
app.route('/', orgRoutes);
