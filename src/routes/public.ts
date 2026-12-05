import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { escHtml, renderPage } from '../brand';
import { newId } from '../crypto';
import { HR_SERVICE_MANIFEST } from '../domain/authz-manifest';
import { validateCandidateApplication } from '../domain/recruiting';
import { computeSlaDueAt } from '../domain/stewardship';
import type { OrgRecord } from '../domain/types';
import { type AppEnv, problem, readJson } from '../http';
import { withinLimit } from '../rate-limit';
import { pickLang, t } from '../i18n';

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.use('/v1/public/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'] }));

interface PublicJobRow {
  id: string;
  org_id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  remote_policy: string;
  description: string;
  requirements: string;
  values_prompt: string;
  published_at: number | null;
}

async function resolveOrg(db: D1Database, orgKey: string): Promise<OrgRecord | null> {
  return db
    .prepare("SELECT * FROM orgs WHERE (id = ? OR slug = ?) AND status = 'active' LIMIT 1")
    .bind(orgKey, orgKey)
    .first<OrgRecord>();
}

/** 2earl ecosystem service & Authz manifest for login.2earl.com */
publicRoutes.get('/v1/manifest.json', (c) => c.json(HR_SERVICE_MANIFEST));

/** Public JSON feed of published jobs for an organization (consumable by 2earl.com/careers) */
publicRoutes.get('/v1/public/orgs/:orgKey/jobs', async (c) => {
  const org = await resolveOrg(c.env.DB, c.req.param('orgKey'));
  if (!org) return problem(c, 404, 'org_not_found');

  const rows = await c.env.DB.prepare(
    `SELECT id, org_id, slug, title, department, location, employment_type, remote_policy,
            description, requirements, values_prompt, published_at
     FROM jobs
     WHERE org_id = ? AND status = 'published'
     ORDER BY published_at DESC, created_at DESC`,
  )
    .bind(org.id)
    .all<PublicJobRow>();

  return c.json(
    {
      org: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        careers_url: `${c.env.ORIGIN}/careers/${org.slug}`,
      },
      jobs: rows.results.map((j) => ({
        ...j,
        apply_url: `${c.env.ORIGIN}/v1/public/orgs/${org.slug}/jobs/${j.slug}/apply`,
      })),
    },
    200,
    { 'cache-control': 'public, max-age=60' },
  );
});

publicRoutes.get('/v1/public/orgs/:orgKey/jobs/:jobId', async (c) => {
  const org = await resolveOrg(c.env.DB, c.req.param('orgKey'));
  if (!org) return problem(c, 404, 'org_not_found');

  const jobKey = c.req.param('jobId');
  const job = await c.env.DB.prepare(
    `SELECT id, org_id, slug, title, department, location, employment_type, remote_policy,
            description, requirements, values_prompt, published_at
     FROM jobs
     WHERE org_id = ? AND (id = ? OR slug = ?) AND status = 'published'
     LIMIT 1`,
  )
    .bind(org.id, jobKey, jobKey)
    .first<PublicJobRow>();

  if (!job) return problem(c, 404, 'job_not_found');
  return c.json({ org: { id: org.id, name: org.name, slug: org.slug }, job });
});

/** "Meet first" / values-aligned candidate application endpoint */
publicRoutes.post('/v1/public/orgs/:orgKey/jobs/:jobId/apply', async (c) => {
  const org = await resolveOrg(c.env.DB, c.req.param('orgKey'));
  if (!org) return problem(c, 404, 'org_not_found');

  const jobKey = c.req.param('jobId');
  const job = await c.env.DB.prepare(
    "SELECT id FROM jobs WHERE org_id = ? AND (id = ? OR slug = ?) AND status = 'published' LIMIT 1",
  )
    .bind(org.id, jobKey, jobKey)
    .first<{ id: string }>();
  if (!job) return problem(c, 404, 'job_not_found');

  const body = await readJson(c);
  if (!body) return problem(c, 400, 'invalid_json');

  // A few applications an hour from one address to one organization; enough for a person,
  // not for a script filling a team's inbox.
  const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
  if (!(await withinLimit(c.env.DB, `apply:${org.id}:${ip}`, 5, 3600, systemClock.now()))) {
    return problem(c, 429, 'too_many_applications');
  }

  const parsed = validateCandidateApplication(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);

  const now = systemClock.now();
  const id = newId('cand');
  const d = parsed.data;
  const initialStage = d.meet_first_note.length > 0 ? 'meet_first' : 'applied';
  const slaDueAt = computeSlaDueAt(now, org.response_sla_days);

  await c.env.DB.prepare(
    `INSERT INTO candidates
       (id, org_id, job_id, full_name, email, phone, linkedin_url, portfolio_url,
        meet_first_note, stage, source, consent_at, sla_due_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'careers', ?, ?, ?, ?)`,
  )
    .bind(
      id,
      org.id,
      job.id,
      d.full_name,
      d.email,
      d.phone ?? null,
      d.linkedin_url ?? null,
      d.portfolio_url ?? null,
      d.meet_first_note,
      initialStage,
      now,
      slaDueAt,
      now,
      now,
    )
    .run();

  await appendAudit(c.env.DB, {
    org_id: org.id,
    at: now,
    actor_type: 'public',
    actor_id: 'careers-form',
    action: 'candidate.applied',
    target_type: 'candidate',
    target_id: id,
    detail: { job_id: job.id, stage: initialStage },
  });

  return c.json(
    { id, job_id: job.id, stage: initialStage, sla_due_at: slaDueAt, created_at: now },
    201,
  );
});

/** Publicly readable HTML careers page per org, with an application form for each opening. */
publicRoutes.get('/careers/:orgKey', async (c) => {
  const lang = pickLang(c.req.query('lang') ?? c.req.header('accept-language'));
  const dict = t(lang);
  const org = await resolveOrg(c.env.DB, c.req.param('orgKey'));
  if (!org) return c.html(renderPage(lang, '404', '<h1>404</h1>'), 404);

  const rows = await c.env.DB.prepare(
    `SELECT id, slug, title, department, location, employment_type, remote_policy, description,
            requirements, values_prompt
     FROM jobs
     WHERE org_id = ? AND status = 'published'
     ORDER BY published_at DESC, created_at DESC`,
  )
    .bind(org.id)
    .all<PublicJobRow>();

  const words = dict as unknown as Record<string, string>;
  const applyForm = (j: PublicJobRow) => `<details>
      <summary>${escHtml(dict.applyNow)}</summary>
      <form data-api="/v1/public/orgs/${escHtml(org.slug)}/jobs/${escHtml(j.id)}/apply"
            data-success="${escHtml(dict.applicationReceived)}" data-error="${escHtml(dict.applyFailed)}">
        <div class="row">
          <label class="field"><span>${escHtml(dict.fullName)}</span>
            <input type="text" name="full_name" required minlength="2" maxlength="120" autocomplete="name" /></label>
          <label class="field"><span>${escHtml(dict.email)}</span>
            <input type="email" name="email" required maxlength="180" autocomplete="email" /></label>
        </div>
        <div class="row">
          <label class="field"><span>${escHtml(dict.phoneOptional)}</span>
            <input type="tel" name="phone" maxlength="40" autocomplete="tel" /></label>
          <label class="field"><span>${escHtml(dict.linkedinOptional)}</span>
            <input type="url" name="linkedin_url" maxlength="300" /></label>
          <label class="field"><span>${escHtml(dict.portfolioOptional)}</span>
            <input type="url" name="portfolio_url" maxlength="300" /></label>
        </div>
        <label class="field"><span>${escHtml(dict.meetFirstHeading)} — ${escHtml(j.values_prompt || dict.meetFirstHint)}</span>
          <textarea name="meet_first_note" maxlength="4000" rows="5"></textarea></label>
        <label class="check"><input type="checkbox" name="consent" required /> <span>${escHtml(dict.consentLabel)}</span></label>
        <button class="btn" type="submit">${escHtml(dict.submitApplication)}</button>
        <p role="status" aria-live="polite"></p>
      </form>
    </details>`;

  const jobsHtml =
    rows.results.length === 0
      ? `<p class="muted">${escHtml(dict.noOpenRoles)}</p>`
      : rows.results
          .map(
            (j) => `<article class="card" id="${escHtml(j.slug)}">
              <h2>${escHtml(j.title)}</h2>
              <p class="muted">
                <span class="badge">${escHtml(j.department)}</span>
                <span class="badge">${escHtml(j.location)}</span>
                <span class="badge">${escHtml(words[j.remote_policy] ?? j.remote_policy)}</span>
                <span class="badge">${escHtml(words[j.employment_type] ?? j.employment_type)}</span>
              </p>
              <p style="white-space:pre-line">${escHtml(j.description)}</p>
              ${j.requirements ? `<h3>${escHtml(dict.requirementsHeading)}</h3><p style="white-space:pre-line">${escHtml(j.requirements)}</p>` : ''}
              ${applyForm(j)}
            </article>`,
          )
          .join('\n');

  const html = renderPage(
    lang,
    `${org.name} — ${dict.careersTitle}`,
    `<header style="margin-bottom:2rem">
      <h1>${escHtml(org.name)} — ${escHtml(dict.careersTitle)}</h1>
      <p class="muted">${escHtml(dict.careersSubtitle)}</p>
      <p class="notice">${escHtml(dict.responseWithin(org.response_sla_days))}</p>
    </header>
    ${jobsHtml}`,
    { forms: true, description: `${org.name} — ${dict.careersTitle}` },
  );
  return c.html(html);
});
