import { type Context, Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { requirePermission, requireStepUp } from '../authz';
import { escHtml, renderPage } from '../brand';
import { dateText } from '../console/forms';
import { b64u, newId, sha256Hex } from '../crypto';
import { formatMoney, offerOpen, validateOfferInput } from '../domain/offers';
import type { PeopleEmploymentType } from '../domain/types';
import { hireCandidate } from '../hiring';
import { type AppEnv, getAuth, problem, readJson } from '../http';
import { type Lang, mailText, offerText } from '../i18n';
import { readAccountLocale, resolveLang } from '../lang';
import { sendMail } from '../mail';
import { plainTextHtml } from '../web/text';

/**
 * Written offers (WP-43). Made by an organization admin after a strong sign-in (they carry pay),
 * sent to the candidate as a private link, and answered by the candidate alone. Accepting hires:
 * the person's record, pay terms from the start date and onboarding, in one step.
 */
export const offerRoutes = new Hono<AppEnv>();

offerRoutes.use('/v1/orgs/:orgId/candidates/:candidateId/offers', requireAuth);
offerRoutes.use('/v1/orgs/:orgId/offers/*', requireAuth);

const offerKey = (secret: string) => sha256Hex(`hr-offer:${secret}`);
const today = (now: number) => new Date(now * 1000).toISOString().slice(0, 10);

offerRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/offers',
  requirePermission('hr:org.admin', { type: 'candidate', param: 'candidateId' }),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);
    const cand = await c.env.DB.prepare(
      `SELECT c.email, c.stage, j.title AS job_title, o.name AS org_name, o.contact_email
       FROM candidates c JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       JOIN orgs o ON o.id = c.org_id
       WHERE c.id = ? AND c.org_id = ?`,
    )
      .bind(candidateId, orgId)
      .first<{
        email: string;
        stage: string;
        job_title: string;
        org_name: string;
        contact_email: string | null;
      }>();
    if (!cand) return problem(c, 404, 'candidate_not_found');
    if (cand.stage !== 'interview' && cand.stage !== 'offer') {
      return problem(c, 409, 'not_ready_for_offer');
    }
    const now = systemClock.now();
    const open = await c.env.DB.prepare(
      "SELECT id FROM offers WHERE org_id = ? AND candidate_id = ? AND status = 'sent' AND expires_on >= ?",
    )
      .bind(orgId, candidateId, today(now))
      .first<{ id: string }>();
    if (open) return problem(c, 409, 'offer_open');

    const parsed = validateOfferInput((await readJson(c)) ?? {}, today(now));
    if (!parsed.ok) return problem(c, 422, parsed.error);
    const d = parsed.data;
    const id = newId('offer');
    const secret = b64u.enc(crypto.getRandomValues(new Uint8Array(32)));
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO offers (id, org_id, candidate_id, job_title, employment_type, start_date, currency,
                             monthly_amount_minor, payment_day, promises, status, expires_on, token_hash,
                             created_by, sent_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        orgId,
        candidateId,
        cand.job_title,
        d.employment_type,
        d.start_date,
        d.currency,
        d.monthly_amount_minor,
        d.payment_day,
        d.promises,
        d.expires_on,
        await offerKey(secret),
        auth.subject.id,
        now,
        now,
      ),
      // Sending an offer is answering the candidate.
      c.env.DB.prepare(
        "UPDATE candidates SET stage = 'offer', last_responded_at = ?, updated_at = ? WHERE id = ? AND org_id = ?",
      ).bind(now, now, candidateId, orgId),
    ]);
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'offer.sent',
      target_type: 'candidate',
      target_id: candidateId,
      detail: { offer_id: id, expires_on: d.expires_on },
    });
    const lang = await resolveLang(c, auth.subject.type === 'user' ? auth.subject.id : null);
    const ot = offerText(lang);
    const url = `${c.env.ORIGIN}/offers/${secret}`;
    const emailed = await sendMail(c.env, {
      to: cand.email,
      fromName: cand.org_name,
      subject: ot.mailSubject(cand.org_name, cand.job_title),
      paragraphs: ot.mailBody(cand.job_title, dateText(lang, d.expires_on)),
      action: { label: ot.mailOpen, url },
      footer: cand.contact_email
        ? mailText(lang).footerReply(cand.org_name)
        : mailText(lang).footer(cand.org_name),
      replyTo: cand.contact_email,
    });
    return c.json({ id, status: 'sent', expires_on: d.expires_on, emailed }, 201);
  },
);

offerRoutes.post(
  '/v1/orgs/:orgId/offers/:offerId/withdraw',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const offer = await c.env.DB.prepare(
      `SELECT f.id, f.candidate_id, f.job_title, c.email, o.name AS org_name
       FROM offers f JOIN candidates c ON c.id = f.candidate_id AND c.org_id = f.org_id
       JOIN orgs o ON o.id = f.org_id
       WHERE f.id = ? AND f.org_id = ? AND f.status = 'sent'`,
    )
      .bind(c.req.param('offerId'), orgId)
      .first<{
        id: string;
        candidate_id: string;
        job_title: string;
        email: string;
        org_name: string;
      }>();
    if (!offer) return problem(c, 409, 'offer_closed');
    const body = (await readJson(c)) ?? {};
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : '';
    const now = systemClock.now();
    await c.env.DB.prepare(
      "UPDATE offers SET status = 'withdrawn', responded_at = ?, updated_at = ? WHERE id = ? AND org_id = ?",
    )
      .bind(now, now, offer.id, orgId)
      .run();
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'offer.withdrawn',
      target_type: 'candidate',
      target_id: offer.candidate_id,
      detail: { offer_id: offer.id },
    });
    const lang = await resolveLang(c, auth.subject.type === 'user' ? auth.subject.id : null);
    const ot = offerText(lang);
    await sendMail(c.env, {
      to: offer.email,
      fromName: offer.org_name,
      subject: ot.mailWithdrawnSubject(offer.org_name),
      paragraphs: ot.mailWithdrawnBody(offer.job_title, note),
      footer: mailText(lang).footer(offer.org_name),
    });
    return c.json({ id: offer.id, status: 'withdrawn' });
  },
);

interface PublicOffer {
  id: string;
  org_id: string;
  candidate_id: string;
  job_title: string;
  employment_type: string;
  start_date: string;
  currency: string;
  monthly_amount_minor: number;
  payment_day: number;
  promises: string;
  status: string;
  expires_on: string;
  created_by: string;
  full_name: string;
  email: string;
  department: string;
  org_name: string;
}

async function findOffer(db: D1Database, secret: string): Promise<PublicOffer | null> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(secret)) return null;
  return db
    .prepare(
      `SELECT f.*, c.full_name, c.email, j.department, o.name AS org_name
       FROM offers f
       JOIN candidates c ON c.id = f.candidate_id AND c.org_id = f.org_id
       JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       JOIN orgs o ON o.id = f.org_id
       WHERE f.token_hash = ?`,
    )
    .bind(await offerKey(secret))
    .first<PublicOffer>();
}

/** The candidate's own copy of the offer, with their two answers. */
offerRoutes.get('/offers/:secret', async (c) => {
  const lang = await resolveLang(c, null);
  const ot = offerText(lang);
  c.header('cache-control', 'no-store');
  c.header('referrer-policy', 'no-referrer');
  c.header('x-robots-tag', 'noindex');
  const offer = await findOffer(c.env.DB, c.req.param('secret'));
  if (!offer) return c.html(renderPage(lang, '404', `<h1>404</h1>`), 404);
  const now = systemClock.now();
  const open = offerOpen(offer, today(now));
  const api = `/v1/public/offers/${encodeURIComponent(c.req.param('secret'))}`;
  const row = (k: string, v: string) =>
    `<tr><th scope="row">${escHtml(k)}</th><td>${escHtml(v)}</td></tr>`;
  const statusLine = open
    ? ''
    : `<p class="notice">${escHtml(ot.statuses[offer.status === 'sent' ? 'expired' : offer.status] ?? ot.closed)}</p>`;
  const answers = open
    ? `<div class="actions" style="align-items:flex-start;gap:1.5rem;flex-wrap:wrap">
        <form data-api="${api}/accept" data-confirm="${escHtml(ot.confirmAccept)}" data-success="${escHtml(ot.accepted)}"><button class="btn" type="submit">${escHtml(ot.accept)}</button><p class="form-status" role="status"></p></form>
        <form data-api="${api}/decline" data-success="${escHtml(ot.declined)}"><label class="field"><span>${escHtml(ot.declineNote)}</span><textarea name="note" rows="2" maxlength="1000"></textarea></label><button class="btn-quiet" type="submit">${escHtml(ot.decline)}</button><p class="form-status" role="status"></p></form>
      </div>`
    : '';
  const body = `<header class="hero" style="padding-top:1.5rem"><p class="muted">${escHtml(offer.org_name)}</p><h1>${escHtml(ot.pageTitle(offer.org_name))}</h1><p class="lead">${escHtml(ot.pageLede(offer.job_title))}</p></header>
    ${statusLine}
    <section class="card"><table class="table"><tbody>
      ${row(ot.rows.job, offer.job_title)}
      ${row(ot.rows.start, dateText(lang, offer.start_date))}
      ${row(ot.rows.employment, ot.employmentTypes[offer.employment_type] ?? offer.employment_type)}
      ${row(ot.rows.pay, ot.payLine(formatMoney(offer.monthly_amount_minor, offer.currency, lang)))}
      ${row(ot.rows.paymentDay, ot.paymentDayLine(offer.payment_day))}
      ${row(ot.rows.expires, dateText(lang, offer.expires_on))}
    </tbody></table>
    ${offer.promises ? `<h2>${escHtml(ot.promisesHeading)}</h2>${plainTextHtml(offer.promises)}` : ''}
    </section>
    ${answers}`;
  return c.html(renderPage(lang, ot.pageTitle(offer.org_name), body, { forms: true }));
});

async function tellTheTeam(
  c: Context<AppEnv>,
  offer: PublicOffer,
  accepted: boolean,
  note: string,
): Promise<void> {
  const maker = await c.env.DB.prepare(
    "SELECT email FROM people WHERE org_id = ? AND user_id = ? AND status != 'terminated'",
  )
    .bind(offer.org_id, offer.created_by)
    .first<{ email: string }>();
  if (!maker) return;
  const lang: Lang = (await readAccountLocale(c.env.AUTH_SERVER, offer.created_by)) ?? 'tr';
  const ot = offerText(lang);
  await sendMail(c.env, {
    to: maker.email,
    fromName: offer.org_name,
    subject: ot.mailAnsweredSubject(accepted, offer.job_title),
    paragraphs: ot.mailAnsweredBody(accepted, offer.job_title, note),
    action: {
      label: mailText(lang).open,
      url: `${c.env.ORIGIN}/app?tab=jobs&candidate=${encodeURIComponent(offer.candidate_id)}`,
    },
    footer: mailText(lang).footer(offer.org_name),
  });
}

offerRoutes.post('/v1/public/offers/:secret/accept', async (c) => {
  const lang = await resolveLang(c, null);
  const offer = await findOffer(c.env.DB, c.req.param('secret'));
  if (!offer) return problem(c, 404, 'offer_not_found');
  const now = systemClock.now();
  if (!offerOpen(offer, today(now))) return problem(c, 409, 'offer_closed');
  // Claim the offer first, so two clicks can't hire twice.
  const claimed = await c.env.DB.prepare(
    "UPDATE offers SET status = 'accepted', responded_at = ?, updated_at = ? WHERE id = ? AND status = 'sent'",
  )
    .bind(now, now, offer.id)
    .run();
  if (claimed.meta.changes === 0) return problem(c, 409, 'offer_closed');
  const hired = await hireCandidate(c.env.DB, {
    orgId: offer.org_id,
    candidateId: offer.candidate_id,
    fullName: offer.full_name,
    email: offer.email,
    title: offer.job_title,
    department: offer.department,
    employmentType: offer.employment_type as PeopleEmploymentType,
    startDate: offer.start_date,
    actor: { type: 'public', id: 'candidate' },
    now,
    pay: {
      currency: offer.currency,
      monthly_amount_minor: offer.monthly_amount_minor,
      payment_day: offer.payment_day,
    },
  });
  if (hired.ok) {
    await c.env.DB.prepare('UPDATE offers SET person_id = ? WHERE id = ?')
      .bind(hired.personId, offer.id)
      .run();
  }
  await appendAudit(c.env.DB, {
    org_id: offer.org_id,
    at: now,
    actor_type: 'public',
    actor_id: 'candidate',
    action: 'offer.accepted',
    target_type: 'candidate',
    target_id: offer.candidate_id,
    detail: { offer_id: offer.id, person_created: hired.ok },
  });
  await tellTheTeam(c, offer, true, '');
  return c.json({ status: 'accepted', message: offerText(lang).accepted });
});

offerRoutes.post('/v1/public/offers/:secret/decline', async (c) => {
  const lang = await resolveLang(c, null);
  const offer = await findOffer(c.env.DB, c.req.param('secret'));
  if (!offer) return problem(c, 404, 'offer_not_found');
  const now = systemClock.now();
  if (!offerOpen(offer, today(now))) return problem(c, 409, 'offer_closed');
  const body = (await readJson(c)) ?? {};
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
  const res = await c.env.DB.prepare(
    "UPDATE offers SET status = 'declined', decline_note = ?, responded_at = ?, updated_at = ? WHERE id = ? AND status = 'sent'",
  )
    .bind(note, now, now, offer.id)
    .run();
  if (res.meta.changes === 0) return problem(c, 409, 'offer_closed');
  await appendAudit(c.env.DB, {
    org_id: offer.org_id,
    at: now,
    actor_type: 'public',
    actor_id: 'candidate',
    action: 'offer.declined',
    target_type: 'candidate',
    target_id: offer.candidate_id,
    detail: { offer_id: offer.id },
  });
  await tellTheTeam(c, offer, false, note);
  return c.json({ status: 'declined', message: offerText(lang).declined });
});
