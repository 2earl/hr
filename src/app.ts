import { Hono } from 'hono';
import { oidcAuth } from './auth/oidc';
import { type AppEnv, securityHeaders } from './http';
import { FORMS_JS } from './web/assets';
import { appUiRoutes } from './routes/app-ui';
import { homeRoutes } from './routes/home';
import { jobRoutes } from './routes/jobs';
import { leaveRoutes } from './routes/leave';
import { meRoutes } from './routes/me';
import { orgRoutes } from './routes/org';
import { peopleRoutes } from './routes/people';
import { publicRoutes } from './routes/public';

export const app = new Hono<AppEnv>();

app.use('*', securityHeaders);

app.get('/assets/forms.js', (c) =>
  c.body(FORMS_JS, 200, {
    'content-type': 'text/javascript; charset=utf-8',
    'cache-control': 'public, max-age=300',
  }),
);

app.get('/healthz', (c) => c.json({ ok: true, service: 'hr', region: 'eu' }));

app.route('/', homeRoutes);
app.route('/auth', oidcAuth);
app.route('/', appUiRoutes);
app.route('/', publicRoutes);
app.route('/', jobRoutes);
app.route('/', meRoutes);
app.route('/', peopleRoutes);
app.route('/', leaveRoutes);
app.route('/', orgRoutes);
