import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import { validateOfferInput } from '../src/domain/offers';
import { runDailyUpkeep } from '../src/upkeep';

/** WP-43: written offers the candidate answers themselves. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(a: string): Promise<void>;
};
const mail = (env as unknown as { MAIL_RELAY: Fetcher }).MAIL_RELAY;
const sent = async () =>
  (await (await mail.fetch('https://mail.test/__sent')).json()) as {
    to: string;
    subject: string;
    text: string;
  }[];

const ORG = 'org_offer';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const call = (token: string, path: string, body: unknown = {}) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { authorization: token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const pub = (path: string, body: unknown = {}) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const now = Math.floor(Date.now() / 1000);
const iso = (d: number) => new Date((now + d * 86_400) * 1000).toISOString().slice(0, 10);
const CAND = 'cand_offer';
const offer = {
  start_date: iso(20),
  employment_type: 'full_time',
  monthly_amount: 45000.5,
  currency: 'TRY',
  payment_day: 5,
  expires_in_days: 7,
  promises: 'Haftada iki gün uzaktan çalışma.\nHer çeyrek bir gelişim görüşmesi.',
};
const linkFrom = async () => {
  const box = await sent();
  const m = /https:\/\/hr\.2earl\.com\/offers\/([A-Za-z0-9_-]+)/.exec(
    box[box.length - 1]?.text ?? '',
  );
  return m?.[1] ?? '';
};

beforeEach(async () => {
  await login.testReset();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
  await env.DB.exec(
    'DELETE FROM offers; DELETE FROM compensation_terms; DELETE FROM console_sessions; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Teklif A.Ş.', slug: 'teklif' });
  await call(ADMIN, `/v1/orgs/${ORG}/people`, {
    full_name: 'Ayşe Kaya',
    email: 'ayse@teklif.com',
    start_date: '2025-01-01',
    user_id: 'usr_admin',
  });
  const job = await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
    title: 'Muhasebeci',
    department: 'Finans',
    location: 'Ankara',
    employment_type: 'full_time',
    remote_policy: 'onsite',
    description: 'Hesapları düzenli tutacaksınız.',
    publish: true,
  });
  const jobId = ((await job.json()) as { id: string }).id;
  await env.DB.prepare(
    "INSERT INTO candidates (id, org_id, job_id, full_name, email, stage, consent_at, created_at, updated_at) VALUES (?, ?, ?, 'Zeynep Arslan', 'zeynep@ornek.com', 'interview', 1, 1, 1)",
  )
    .bind(CAND, ORG, jobId)
    .run();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
});

describe('offer rules', () => {
  it('needs a start date from today, a positive pay and 3–30 days to answer', () => {
    const today = iso(0);
    expect(validateOfferInput({ ...offer, start_date: iso(-1) }, today)).toEqual({
      ok: false,
      error: 'offer_start_in_past',
    });
    expect(validateOfferInput({ ...offer, monthly_amount: 0 }, today)).toEqual({
      ok: false,
      error: 'invalid_monthly_amount',
    });
    expect(validateOfferInput({ ...offer, expires_in_days: 60 }, today)).toEqual({
      ok: false,
      error: 'invalid_expiry',
    });
    const ok = validateOfferInput(offer, today);
    expect(ok.ok && ok.data.monthly_amount_minor).toBe(4_500_050);
  });
});

describe('written offers', () => {
  it('sends a private link; accepting hires with the pay terms from the start date', async () => {
    expect(
      (
        await call(
          `Bearer w:usr_admin:${ORG}:hr:console`,
          `/v1/orgs/${ORG}/candidates/${CAND}/offers`,
          offer,
        )
      ).status,
    ).toBe(403);
    const res = await call(ADMIN, `/v1/orgs/${ORG}/candidates/${CAND}/offers`, offer);
    expect(res.status).toBe(201);
    expect((await call(ADMIN, `/v1/orgs/${ORG}/candidates/${CAND}/offers`, offer)).status).toBe(
      409,
    ); // one open offer
    const secret = await linkFrom();
    expect(secret.length).toBeGreaterThan(40);
    const box = await sent();
    expect(box[0]?.to).toBe('zeynep@ornek.com');
    expect(box[0]?.text).not.toContain('45');

    const page = await (
      await exports.default.fetch(`https://hr.2earl.com/offers/${secret}`)
    ).text();
    expect(page).toContain('Muhasebeci');
    expect(page).toContain('45.000,50');
    expect(page).toContain('Haftada iki gün uzaktan çalışma.');
    expect(page).toContain(`/v1/public/offers/${secret}/accept`);

    const accepted = await pub(`/v1/public/offers/${secret}/accept`);
    expect(accepted.status).toBe(200);
    expect((await pub(`/v1/public/offers/${secret}/accept`)).status).toBe(409); // once
    const person = await env.DB.prepare(
      "SELECT id, start_date, status FROM people WHERE org_id = ? AND email = 'zeynep@ornek.com'",
    )
      .bind(ORG)
      .first<{ id: string; start_date: string; status: string }>();
    expect(person).toMatchObject({ start_date: offer.start_date, status: 'onboarding' });
    const term = await env.DB.prepare(
      'SELECT monthly_amount_minor, payment_day, effective_from FROM compensation_terms WHERE person_id = ?',
    )
      .bind(person?.id)
      .first();
    expect(term).toEqual({
      monthly_amount_minor: 4_500_050,
      payment_day: 5,
      effective_from: offer.start_date,
    });
    expect(
      await env.DB.prepare('SELECT stage FROM candidates WHERE id = ?').bind(CAND).first(),
    ).toEqual({ stage: 'hired' });
    const team = (await sent()).find((m) => m.to === 'ayse@teklif.com');
    expect(team?.subject).toContain('kabul edildi');
    const audit = await env.DB.prepare(
      "SELECT detail_json FROM audit_logs WHERE action = 'offer.sent'",
    ).first<{ detail_json: string }>();
    expect(audit?.detail_json).not.toContain('4500050');
  });

  it('can be declined with a note, withdrawn with a note, or expire', async () => {
    await call(ADMIN, `/v1/orgs/${ORG}/candidates/${CAND}/offers`, offer);
    const first = await linkFrom();
    expect(
      (await pub(`/v1/public/offers/${first}/decline`, { note: 'Başka bir teklifi kabul ettim.' }))
        .status,
    ).toBe(200);
    expect((await sent()).find((m) => m.to === 'ayse@teklif.com')?.text).toContain(
      'Başka bir teklifi kabul ettim.',
    );

    await call(ADMIN, `/v1/orgs/${ORG}/candidates/${CAND}/offers`, offer);
    const second = await linkFrom();
    const open = await env.DB.prepare("SELECT id FROM offers WHERE status = 'sent'").first<{
      id: string;
    }>();
    expect(
      (
        await call(ADMIN, `/v1/orgs/${ORG}/offers/${open?.id}/withdraw`, {
          note: 'Bütçe onayı çıkmadı; özür dileriz.',
        })
      ).status,
    ).toBe(200);
    expect((await sent()).at(-1)?.text).toContain('Bütçe onayı çıkmadı');
    expect((await pub(`/v1/public/offers/${second}/accept`)).status).toBe(409);

    await call(ADMIN, `/v1/orgs/${ORG}/candidates/${CAND}/offers`, offer);
    const third = await linkFrom();
    await runDailyUpkeep(env, now + 10 * 86_400);
    expect(
      await env.DB.prepare("SELECT COUNT(*) AS n FROM offers WHERE status = 'expired'").first(),
    ).toEqual({ n: 1 });
    const page = await (
      await exports.default.fetch(`https://hr.2earl.com/offers/${third}`)
    ).text();
    expect(page).toContain('Süresi doldu');
    expect(page).not.toContain('/accept');
  });

  it('shows pay on the candidate page to admins only', async () => {
    await call(ADMIN, `/v1/orgs/${ORG}/candidates/${CAND}/offers`, offer);
    const cookie = await consoleCookie('usr_admin', ORG);
    const html = async () =>
      (
        await exports.default.fetch(`https://hr.2earl.com/app?tab=jobs&candidate=${CAND}`, {
          headers: { cookie },
        })
      ).text();
    expect(await html()).toContain('45.000,50');
    await login.testDeny('hr:org.admin');
    const other = await html();
    expect(other).toContain('Yanıt bekleniyor');
    expect(other).not.toContain('45.000,50');
  });
});
