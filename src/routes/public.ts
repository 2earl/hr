import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { escHtml, publicTopbar, renderPage } from '../brand';
import { b64u, newId, sha256Hex } from '../crypto';
import { HR_SERVICE_MANIFEST } from '../domain/authz-manifest';
import { validateCandidateApplication } from '../domain/recruiting';
import { computeSlaDueAt } from '../domain/stewardship';
import type { OrgRecord } from '../domain/types';
import { type AppEnv, problem, readJson } from '../http';
import { withinLimit } from '../rate-limit';
import { dateText } from '../console/forms';
import { type Dictionary, type Lang, mailText, statusText, t, workspaceText } from '../i18n';
import { type PublicPromise, publicPromise } from '../promise';
import { sendMail } from '../mail';
import { plainTextHtml } from '../web/text';
import { resolveLang } from '../lang';

export const publicRoutes = new Hono<AppEnv>();

const statusKey = (secret: string) => sha256Hex(`hr-candidate-status:${secret}`);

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

/** The answer track record under the promise, when the organization publishes it (WP-41). */
function trackRecordHtml(
  dict: Dictionary,
  lang: Lang,
  slaDays: number,
  record: PublicPromise | null,
): string {
  if (!record) return '';
  const median =
    record.medianDays === null
      ? ''
      : ` ${dict.trackRecordMedian(workspaceText(lang).report.days(record.medianDays))}`;
  return `<p class="muted">${escHtml(dict.trackRecord(record.percent, slaDays, record.settled, record.windowDays) + median)}</p>`;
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
        html_url: `${c.env.ORIGIN}/careers/${org.slug}/${j.slug}`,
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
    "SELECT id, title FROM jobs WHERE org_id = ? AND (id = ? OR slug = ?) AND status = 'published' LIMIT 1",
  )
    .bind(org.id, jobKey, jobKey)
    .first<{ id: string; title: string }>();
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
  // The candidate's private status page: only the secret's hash is kept.
  const statusSecret = b64u.enc(crypto.getRandomValues(new Uint8Array(32)));
  const statusHash = await statusKey(statusSecret);
  const initialStage = d.meet_first_note.length > 0 ? 'meet_first' : 'applied';
  const slaDueAt = computeSlaDueAt(now, org.response_sla_days);

  await c.env.DB.prepare(
    `INSERT INTO candidates
       (id, org_id, job_id, full_name, email, phone, linkedin_url, portfolio_url,
        meet_first_note, stage, source, consent_at, sla_due_at, status_token_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'careers', ?, ?, ?, ?, ?)`,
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
      statusHash,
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

  // The receipt, with the private status link, so the candidate never depends on this page.
  const statusUrl = `${c.env.ORIGIN}/careers/status/${statusSecret}`;
  const lang = await resolveLang(c, null);
  const mt = mailText(lang);
  const emailed = await sendMail(c.env, {
    to: d.email,
    fromName: org.name,
    subject: mt.appliedSubject(org.name, job.title),
    paragraphs: mt.appliedBody(job.title, dateText(lang, slaDueAt)),
    action: { label: mt.statusLink, url: statusUrl },
    footer: org.contact_email ? mt.footerReply(org.name) : mt.footer(org.name),
    replyTo: org.contact_email ?? null,
  });

  return c.json(
    {
      id,
      job_id: job.id,
      stage: initialStage,
      sla_due_at: slaDueAt,
      created_at: now,
      status_url: statusUrl,
      emailed,
    },
    201,
  );
});

/** The application form for one opening (Meet First note, consent). */
function applyForm(
  org: OrgRecord,
  j: PublicJobRow,
  dict: ReturnType<typeof t>,
  statusLabel: string,
): string {
  return `<form data-api="/v1/public/orgs/${escHtml(org.slug)}/jobs/${escHtml(j.id)}/apply"
      data-success="${escHtml(dict.applicationReceived)}" data-error="${escHtml(dict.applyFailed)}"
      data-status-label="${escHtml(statusLabel)}">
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
    <label class="check"><input type="checkbox" name="consent" required /> <span>${escHtml(dict.consentLabel)} <a href="/privacy" target="_blank" rel="noopener">${escHtml(dict.privacyLink)}</a></span></label>
    <button class="btn" type="submit">${escHtml(dict.submitApplication)}</button>
    <p role="status" aria-live="polite"></p>
  </form>`;
}

const SCHEMA_EMPLOYMENT: Record<string, string> = {
  full_time: 'FULL_TIME',
  part_time: 'PART_TIME',
  contract: 'CONTRACTOR',
  intern: 'INTERN',
};

/**
 * schema.org JobPosting for one opening, so search engines (Google for Jobs) list it with its
 * real fields. Built from the published opening only; nothing internal.
 */
function jobPostingJsonLd(org: OrgRecord, j: PublicJobRow, url: string): string {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: j.title,
    description: [j.description, j.requirements].filter(Boolean).join('\n\n'),
    datePosted: new Date((j.published_at ?? systemClock.now()) * 1000).toISOString().slice(0, 10),
    employmentType: SCHEMA_EMPLOYMENT[j.employment_type] ?? 'OTHER',
    hiringOrganization: { '@type': 'Organization', name: org.name },
    directApply: true,
    url,
  };
  if (j.remote_policy === 'remote') {
    data.jobLocationType = 'TELECOMMUTE';
    data.applicantLocationRequirements = { '@type': 'Country', name: j.location };
  } else {
    data.jobLocation = {
      '@type': 'Place',
      address: { '@type': 'PostalAddress', addressLocality: j.location },
    };
  }
  // A JSON block, never run; `<` escaped so the text can't close the element.
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

const ogTags = (title: string, description: string, url: string) =>
  [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escHtml(title)}" />`,
    `<meta property="og:description" content="${escHtml(description.slice(0, 200))}" />`,
    `<meta property="og:url" content="${escHtml(url)}" />`,
  ].join('\n  ');

const badges = (j: PublicJobRow, words: Record<string, string>) =>
  `<span class="badge">${escHtml(j.department)}</span>
   <span class="badge">${escHtml(j.location)}</span>
   <span class="badge">${escHtml(words[j.remote_policy] ?? j.remote_policy)}</span>
   <span class="badge">${escHtml(words[j.employment_type] ?? j.employment_type)}</span>`;

/** An organization's careers page: its openings, by department, each with a page of its own. */
publicRoutes.get('/careers/:orgKey', async (c) => {
  const lang = await resolveLang(c, null);
  const dict = t(lang);
  const other = lang === 'en' ? 'tr' : 'en';
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const orgKey = c.req.param('orgKey');
  const org = await resolveOrg(c.env.DB, orgKey);
  if (!org)
    return c.html(
      renderPage(
        lang,
        '404',
        `${publicTopbar(lang, { signedIn, switchLangHref: `/careers/${encodeURIComponent(orgKey)}?lang=${other}`, current: 'careers' })}
        <section class="card" style="margin-top:1.5rem">
          <h1 style="margin-top:0">404</h1>
          <p class="muted">${escHtml(dict.orgNotFound)}</p>
          <p><a class="btn-quiet" href="/${lang === 'en' ? '?lang=en' : ''}">${escHtml(dict.backToHome)}</a></p>
        </section>`,
      ),
      404,
    );

  const rows = await c.env.DB.prepare(
    `SELECT id, org_id, slug, title, department, location, employment_type, remote_policy, description,
            requirements, values_prompt, published_at
     FROM jobs
     WHERE org_id = ? AND status = 'published'
     ORDER BY department ASC, published_at DESC, created_at DESC`,
  )
    .bind(org.id)
    .all<PublicJobRow>();

  const words = dict as unknown as Record<string, string>;
  const departments = [...new Set(rows.results.map((j) => j.department))];
  const chosen = c.req.query('department');
  const list = chosen ? rows.results.filter((j) => j.department === chosen) : rows.results;
  const base = `/careers/${encodeURIComponent(org.slug)}`;
  const filters =
    departments.length > 1
      ? `<nav class="actions" aria-label="${escHtml(dict.allDepartments)}" style="margin:0 0 1.5rem">
          <a class="${chosen ? 'btn-quiet' : 'btn'}" href="${base}"${chosen ? '' : ' aria-current="page"'}>${escHtml(dict.allDepartments)}</a>
          ${departments.map((d) => `<a class="${d === chosen ? 'btn' : 'btn-quiet'}" href="${base}?department=${encodeURIComponent(d)}"${d === chosen ? ' aria-current="page"' : ''}>${escHtml(d)}</a>`).join('')}
        </nav>`
      : '';
  const jobsHtml = list.length
    ? `<div class="grid">${list
        .map(
          (j) => `<article class="card" id="${escHtml(j.slug)}">
            <h2 style="margin-top:0;font-size:1.2rem"><a href="${base}/${encodeURIComponent(j.slug)}">${escHtml(j.title)}</a></h2>
            <p class="muted">${badges(j, words)}</p>
            <p class="muted">${escHtml(j.description.slice(0, 180))}${j.description.length > 180 ? '…' : ''}</p>
            <p><a class="btn-quiet" href="${base}/${encodeURIComponent(j.slug)}">${escHtml(dict.applyNow)}</a></p>
          </article>`,
        )
        .join('')}</div>`
    : `<p class="muted">${escHtml(dict.noOpenRoles)}</p>`;

  const url = `${c.env.ORIGIN}${base}`;
  return c.html(
    renderPage(
      lang,
      `${org.name} — ${dict.careersTitle}`,
      `${publicTopbar(lang, { signedIn, switchLangHref: `${base}?lang=${other}`, current: 'careers' })}
      <header class="hero" style="padding-top:1.5rem">
        <p class="muted">${escHtml(dict.rolesCount(rows.results.length))}</p>
        <h1>${escHtml(org.name)} — ${escHtml(dict.careersTitle)}</h1>
        <p class="lead">${escHtml(dict.careersSubtitle)}</p>
        <p class="notice">${escHtml(dict.responseWithin(org.response_sla_days))}</p>
        ${trackRecordHtml(dict, lang, org.response_sla_days, await publicPromise(c.env.DB, org, systemClock.now()))}
      </header>
      ${filters}
      ${jobsHtml}`,
      {
        description: `${org.name} — ${dict.careersTitle}`,
        canonical: url,
        head: ogTags(`${org.name} — ${dict.careersTitle}`, dict.careersSubtitle, url),
      },
    ),
  );
});

interface StatusRow {
  id: string;
  org_id: string;
  stage: string;
  closure_reason: string | null;
  sla_due_at: number | null;
  job_title: string;
  org_name: string;
}

async function findByStatusLink(db: D1Database, secret: string): Promise<StatusRow | null> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(secret)) return null;
  return db
    .prepare(
      `SELECT c.id, c.org_id, c.stage, c.closure_reason, c.sla_due_at, j.title AS job_title, o.name AS org_name
       FROM candidates c
       JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       JOIN orgs o ON o.id = c.org_id
       WHERE c.status_token_hash = ?`,
    )
    .bind(await statusKey(secret))
    .first<StatusRow>();
}

/** The candidate's private page: where their application stands and what was written to them. */
publicRoutes.get('/careers/status/:secret', async (c) => {
  const lang = await resolveLang(c, null);
  const st = statusText(lang);
  c.header('cache-control', 'no-store');
  c.header('referrer-policy', 'no-referrer');
  c.header('x-robots-tag', 'noindex, nofollow');
  const row = await findByStatusLink(c.env.DB, c.req.param('secret'));
  if (!row) {
    return c.html(
      renderPage(lang, st.title, `<section class="card"><p>${escHtml(st.notFound)}</p></section>`),
      404,
    );
  }
  const messages = await c.env.DB.prepare(
    'SELECT subject, body, sent_at FROM candidate_messages WHERE org_id = ? AND candidate_id = ? ORDER BY sent_at DESC LIMIT 50',
  )
    .bind(row.org_id, row.id)
    .all<{ subject: string; body: string; sent_at: number }>();
  const date = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);
  const withdrawn = row.closure_reason === 'withdrawn';
  const open = row.stage !== 'archived' && row.stage !== 'hired';
  const api = `/careers/status/${encodeURIComponent(c.req.param('secret'))}`;
  const action = (path: string, label: string, confirm: string, done: string, quiet: boolean) =>
    `<form data-api="${api}/${path}" data-confirm="${escHtml(confirm)}" data-success="${escHtml(done)}" data-error="${escHtml(st.failed)}" style="display:inline-block;margin-right:0.5rem">
      <button class="${quiet ? 'btn-quiet' : 'btn'}" type="submit">${escHtml(label)}</button><p role="status" aria-live="polite"></p></form>`;
  const body = `<header style="margin-bottom:1.5rem">
      <h1>${escHtml(st.title)}</h1>
      <p class="muted">${escHtml(row.org_name)} · ${escHtml(row.job_title)}</p>
    </header>
    <section class="card">
      <p><span class="badge">${escHtml(withdrawn ? st.withdrawnNote : (st.stages[row.stage] ?? row.stage))}</span></p>
      <p class="muted">${escHtml(st.keepLink)}</p>
    </section>
    <section class="block"><h2>${escHtml(st.messages)}</h2>${
      messages.results.length
        ? messages.results
            .map(
              (m) =>
                `<article class="card"><p class="muted">${date(m.sent_at)}</p><h3>${escHtml(m.subject)}</h3><p style="white-space:pre-line">${escHtml(m.body)}</p></article>`,
            )
            .join('')
        : `<p class="muted">${escHtml(row.sla_due_at ? st.noMessages(date(row.sla_due_at)) : '')}</p>`
    }</section>
    <section class="block">${open ? action('withdraw', st.withdraw, st.withdrawConfirm, st.withdrawn, true) : ''}${action('erase', st.erase, st.eraseConfirm, st.erased, false)}</section>`;
  return c.html(renderPage(lang, st.title, body, { forms: true }));
});

/** The candidate withdraws: closed with the reason "withdrawn", no further steps. */
publicRoutes.post('/careers/status/:secret/withdraw', async (c) => {
  const row = await findByStatusLink(c.env.DB, c.req.param('secret'));
  if (!row) return problem(c, 404, 'application_not_found');
  if (row.stage === 'archived' || row.stage === 'hired')
    return problem(c, 409, 'already_concluded');
  const now = systemClock.now();
  await c.env.DB.prepare(
    "UPDATE candidates SET stage = 'archived', closure_reason = 'withdrawn', sla_due_at = NULL, updated_at = ? WHERE id = ? AND org_id = ?",
  )
    .bind(now, row.id, row.org_id)
    .run();
  await appendAudit(c.env.DB, {
    org_id: row.org_id,
    at: now,
    actor_type: 'public',
    actor_id: 'candidate',
    action: 'candidate.withdrew',
    target_type: 'candidate',
    target_id: row.id,
  });
  return c.json({ ok: true });
});

/** The candidate erases their application (KVKK md. 11, GDPR Art. 17): reviews and notes too. */
publicRoutes.post('/careers/status/:secret/erase', async (c) => {
  const row = await findByStatusLink(c.env.DB, c.req.param('secret'));
  if (!row) return problem(c, 404, 'application_not_found');
  const now = systemClock.now();
  await c.env.DB.prepare('DELETE FROM candidates WHERE id = ? AND org_id = ?')
    .bind(row.id, row.org_id)
    .run();
  await appendAudit(c.env.DB, {
    org_id: row.org_id,
    at: now,
    actor_type: 'public',
    actor_id: 'candidate',
    action: 'candidate.erased_by_candidate',
    target_type: 'candidate',
    target_id: row.id,
  });
  return c.json({ ok: true });
});

/** One opening on its own page: everything about it, the application form, and JobPosting data. */
publicRoutes.get('/careers/:orgKey/:jobKey', async (c) => {
  const lang = await resolveLang(c, null);
  const dict = t(lang);
  const org = await resolveOrg(c.env.DB, c.req.param('orgKey'));
  const jobKey = c.req.param('jobKey');
  const job = org
    ? await c.env.DB.prepare(
        `SELECT id, org_id, slug, title, department, location, employment_type, remote_policy,
                description, requirements, values_prompt, published_at
         FROM jobs WHERE org_id = ? AND (slug = ? OR id = ?) AND status = 'published' LIMIT 1`,
      )
        .bind(org.id, jobKey, jobKey)
        .first<PublicJobRow>()
    : null;
  if (!org || !job) {
    return c.html(
      renderPage(
        lang,
        '404',
        `<h1>404</h1><p>${escHtml(dict.noOpenRoles)}</p>${org ? `<p><a href="/careers/${escHtml(org.slug)}">${escHtml(dict.backToRoles)}</a></p>` : ''}`,
      ),
      404,
    );
  }
  const words = dict as unknown as Record<string, string>;
  const other = lang === 'en' ? 'tr' : 'en';
  const signedIn = Boolean(getCookie(c, 'hr_session', 'host'));
  const basePath = `/careers/${encodeURIComponent(org.slug)}/${encodeURIComponent(job.slug)}`;
  const url = `${c.env.ORIGIN}${basePath}`;
  const body = `${publicTopbar(lang, { signedIn, switchLangHref: `${basePath}?lang=${other}`, current: 'careers' })}
    <p style="margin-top:1.25rem"><a href="/careers/${escHtml(org.slug)}">${escHtml(dict.backToRoles)}</a></p>
    <header style="margin:1rem 0 1.5rem">
      <p class="muted">${escHtml(org.name)}</p>
      <h1 style="margin:0.2rem 0 0.6rem">${escHtml(job.title)}</h1>
      <p class="muted">${badges(job, words)}</p>
    </header>
    <section class="card"><h2 style="margin-top:0;font-size:1.1rem">${escHtml(dict.aboutRole)}</h2>
      ${plainTextHtml(job.description)}
      ${job.requirements ? `<h3>${escHtml(dict.requirementsHeading)}</h3>${plainTextHtml(job.requirements)}` : ''}
    </section>
    <section class="card" id="apply"><h2 style="margin-top:0;font-size:1.1rem">${escHtml(dict.applyHeading)}</h2>
      <p class="notice">${escHtml(dict.responseWithin(org.response_sla_days))}</p>
      ${trackRecordHtml(dict, lang, org.response_sla_days, await publicPromise(c.env.DB, org, systemClock.now()))}
      ${applyForm(org, job, dict, statusText(lang).linkLabel)}
    </section>
    <div class="share-bar muted">
      <span>${escHtml(dict.copyLink)}: <a href="${escHtml(url)}">${escHtml(url)}</a></span>
      <button type="button" class="btn-quiet" data-copy="${escHtml(url)}" style="min-height:2.2rem;padding:0.35rem 0.75rem;font-size:0.85rem">${escHtml(dict.copyBtn)}</button>
    </div>`;
  return c.html(
    renderPage(lang, `${job.title} — ${org.name}`, body, {
      forms: true,
      description: `${job.title} — ${org.name}: ${job.description.slice(0, 140)}`,
      canonical: url,
      head: `${ogTags(`${job.title} — ${org.name}`, job.description, url)}\n  ${jobPostingJsonLd(org, job, url)}`,
    }),
  );
});
