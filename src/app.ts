import { Hono } from 'hono';
import { oidcAuth } from './auth/oidc';
import { type AppEnv, securityHeaders } from './http';
import { FAVICON_SVG, FORMS_JS, THEME_JS } from './web/assets';
import { READEX_PRO_WOFF2_B64 } from './web/font';
import { handleFormPost, noJsPages } from './web/no-js';

const FONT = Uint8Array.from(atob(READEX_PRO_WOFF2_B64), (ch) => ch.charCodeAt(0));
import { aiRoutes } from './routes/ai';
import { appUiRoutes } from './routes/app-ui';
import { calendarRoutes } from './routes/calendar';
import { offerRoutes } from './routes/offers';
import { onboardingRoutes } from './routes/onboarding';
import { homeRoutes } from './routes/home';
import { jobRoutes } from './routes/jobs';
import { leaveRoutes } from './routes/leave';
import { meRoutes } from './routes/me';
import { orgRoutes } from './routes/org';
import { peopleRoutes } from './routes/people';
import { publicRoutes } from './routes/public';

export const app = new Hono<AppEnv>();

app.use('*', securityHeaders);
app.use('*', noJsPages);

app.get('/assets/forms.js', (c) =>
  c.body(FORMS_JS, 200, {
    'content-type': 'text/javascript; charset=utf-8',
    'cache-control': 'public, max-age=300',
  }),
);

app.get('/assets/theme.js', (c) =>
  c.body(THEME_JS, 200, {
    'content-type': 'text/javascript; charset=utf-8',
    'cache-control': 'public, max-age=300',
  }),
);

app.get('/favicon.svg', (c) =>
  c.body(FAVICON_SVG, 200, {
    'content-type': 'image/svg+xml; charset=utf-8',
    'cache-control': 'public, max-age=86400',
  }),
);

app.get('/favicon.ico', (c) =>
  c.body(FAVICON_SVG, 200, {
    'content-type': 'image/svg+xml; charset=utf-8',
    'cache-control': 'public, max-age=86400',
  }),
);

app.get('/robots.txt', (c) =>
  c.text(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /app',
      'Disallow: /auth/',
      'Disallow: /v1/',
      'Disallow: /offers/',
      'Disallow: /careers/status/',
      `Sitemap: ${c.env.ORIGIN}/sitemap.xml`,
    ].join('\n'),
    200,
    { 'cache-control': 'public, max-age=3600' },
  ),
);

app.get('/sitemap.xml', (c) => {
  const origin = c.env.ORIGIN;
  const pages = ['/', '/demo', '/privacy', '/terms'];
  const urls = pages
    .map(
      (path) => `  <url>
    <loc>${origin}${path}</loc>
    <xhtml:link rel="alternate" hreflang="tr" href="${origin}${path}?lang=tr" />
    <xhtml:link rel="alternate" hreflang="en" href="${origin}${path}?lang=en" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}${path}" />
  </url>`,
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>`;
  return c.body(xml, 200, {
    'content-type': 'application/xml; charset=utf-8',
    'cache-control': 'public, max-age=3600',
  });
});

app.get('/assets/readex-pro-latin.woff2', (c) =>
  c.body(FONT, 200, {
    'content-type': 'font/woff2',
    'cache-control': 'public, max-age=31536000, immutable',
  }),
);

// Forms without JavaScript: the same API, reached through the Worker itself.
app.post('/form', (c) =>
  handleFormPost(c, (request) => Promise.resolve(app.fetch(request, c.env, c.executionCtx))),
);

app.get('/healthz', (c) => c.json({ ok: true, service: 'hr', region: 'eu' }));

app.route('/', homeRoutes);
app.route('/auth', oidcAuth);
app.route('/', appUiRoutes);
app.route('/', publicRoutes);
app.route('/', calendarRoutes);
app.route('/', aiRoutes);
app.route('/', offerRoutes);
app.route('/', onboardingRoutes);
app.route('/', jobRoutes);
app.route('/', meRoutes);
app.route('/', peopleRoutes);
app.route('/', leaveRoutes);
app.route('/', orgRoutes);
