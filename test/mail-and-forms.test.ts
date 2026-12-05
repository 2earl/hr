import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';

/** Email that reaches people, and forms that work without JavaScript. */
const login = env.AUTHZ as unknown as { testReset(): Promise<void> };
const mail = (env as unknown as { MAIL_RELAY: Fetcher }).MAIL_RELAY;
type Sent = {
  to: string;
  from: { email: string; name: string };
  subject: string;
  text: string;
  html: string;
};
const sent = async () => (await (await mail.fetch('https://mail.test/__sent')).json()) as Sent[];

const ORG = 'org_mail';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const call = (token: string, path: string, body: unknown) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { authorization: token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const post = (fields: Record<string, string>, headers: Record<string, string> = {}) =>
  exports.default.fetch('https://hr.2earl.com/form', {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields).toString(),
  });

let jobId = '';
let ayse = '';
let mehmet = '';

beforeEach(async () => {
  await login.testReset();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
  await env.DB.exec(
    'DELETE FROM rate_limits; DELETE FROM console_sessions; DELETE FROM candidate_messages; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM leave_requests; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Posta A.Ş.', slug: 'posta' });
  const job = await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
    title: 'Muhasebeci',
    department: 'Finans',
    location: 'Ankara',
    employment_type: 'full_time',
    remote_policy: 'onsite',
    description: 'Hesapları düzenli ve dürüst tutacaksınız.',
    publish: true,
  });
  jobId = ((await job.json()) as { id: string }).id;
  const add = async (body: Record<string, unknown>) =>
    ((await (await call(ADMIN, `/v1/orgs/${ORG}/people`, body)).json()) as { id: string }).id;
  mehmet = await add({
    full_name: 'Mehmet Demir',
    email: 'mehmet@posta.com',
    start_date: '2025-01-01',
    user_id: 'usr_admin',
  });
  ayse = await add({
    full_name: 'Ayşe Kaya',
    email: 'ayse@posta.com',
    start_date: '2025-01-01',
    user_id: 'usr_ayse',
    manager_id: mehmet,
  });
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
});

describe('email', () => {
  it('sends the candidate a receipt with their status link, and every reply', async () => {
    const res = await exports.default.fetch(
      `https://hr.2earl.com/v1/public/orgs/posta/jobs/${jobId}/apply`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
        body: JSON.stringify({
          full_name: 'Zeynep Arslan',
          email: 'zeynep@ornek.com',
          consent: true,
        }),
      },
    );
    expect(res.status).toBe(201);
    const { status_url, emailed, id } = (await res.json()) as {
      status_url: string;
      emailed: boolean;
      id: string;
    };
    expect(emailed).toBe(true);
    let box = await sent();
    expect(box).toHaveLength(1);
    expect(box[0]?.to).toBe('zeynep@ornek.com');
    expect(box[0]?.from).toEqual({ email: 'noreply@2earl.com', name: 'Posta A.Ş.' });
    expect(box[0]?.subject).toContain('Muhasebeci');
    expect(box[0]?.text).toContain(status_url);
    expect(box[0]?.html).toContain(status_url);

    const reply = await call(ADMIN, `/v1/orgs/${ORG}/candidates/${id}/respond`, {
      kind: 'status_update',
      lang: 'tr',
      note: 'Görüşme için sizi arayacağız.',
    });
    expect(((await reply.json()) as { emailed: boolean }).emailed).toBe(true);
    box = await sent();
    expect(box).toHaveLength(2);
    expect(box[1]?.text).toContain('Görüşme için sizi arayacağız.');
  });

  it('tells the manager about a leave request and the person about the decision', async () => {
    const policy = await env.DB.prepare('SELECT id FROM leave_policies WHERE org_id = ?')
      .bind(ORG)
      .first<{ id: string }>();
    const req = await call(
      `Bearer t:usr_ayse:${ORG}:hr:console`,
      `/v1/orgs/${ORG}/leave/requests`,
      {
        person_id: ayse,
        policy_id: policy?.id,
        start_date: '2027-03-01',
        end_date: '2027-03-03',
        reason: 'Aile ziyareti',
      },
    );
    expect(req.status).toBe(201);
    const leaveId = ((await req.json()) as { id: string }).id;
    let box = await sent();
    expect(box.map((m) => m.to)).toEqual(['mehmet@posta.com']);
    expect(box[0]?.subject).toContain('Ayşe Kaya');
    expect(box[0]?.text).not.toContain('Aile ziyareti'); // never why

    await call(ADMIN, `/v1/orgs/${ORG}/leave/requests/${leaveId}/decision`, {
      decision: 'approved',
    });
    box = await sent();
    expect(box[1]?.to).toBe('ayse@posta.com');
    expect(box[1]?.subject).toBe('İzin talebiniz onaylandı');
  });
});

describe('forms without JavaScript', () => {
  it('gives every API form a plain POST to /form with the session’s CSRF token', async () => {
    const cookie = await consoleCookie('usr_admin', ORG, { csrf: 'csrf-123' });
    const html = await (
      await exports.default.fetch('https://hr.2earl.com/app?tab=settings', { headers: { cookie } })
    ).text();
    expect(html).toMatch(
      /<form data-api="\/v1\/orgs\/org_mail\/leave\/policies"[^>]* method="post" action="\/form">/,
    );
    expect(html).toContain('<input type="hidden" name="_csrf" value="csrf-123" />');
    expect(html).toContain('<input type="hidden" name="_back" value="/app?tab=settings" />');
  });

  it('sends the form through the API, goes back with a note, and refuses without the CSRF token', async () => {
    const cookie = await consoleCookie('usr_admin', ORG, { csrf: 'csrf-123' });
    const ok = await post(
      {
        _api: `/v1/orgs/${ORG}/leave/policies`,
        _back: '/app?tab=settings',
        _csrf: 'csrf-123',
        _number: 'annual_days',
        name: 'Mazeret izni',
        leave_type: 'other',
        annual_days: '3',
      },
      { cookie, origin: 'https://hr.2earl.com' },
    );
    expect(ok.status).toBe(303);
    expect(ok.headers.get('location')).toBe('/app?tab=settings');
    const flash = ok.headers.get('set-cookie') ?? '';
    expect(flash).toContain('__Host-hr_flash=');
    const policy = await env.DB.prepare(
      "SELECT annual_days FROM leave_policies WHERE org_id = ? AND name = 'Mazeret izni'",
    )
      .bind(ORG)
      .first<{ annual_days: number }>();
    expect(policy?.annual_days).toBe(3);

    // The note shows on the next page, once.
    const flashCookie = flash.split(';')[0] ?? '';
    const page = await (
      await exports.default.fetch('https://hr.2earl.com/app?tab=settings', {
        headers: { cookie: `${cookie}; ${flashCookie}` },
      })
    ).text();
    expect(page).toContain('<div class="toast" role="status" aria-live="polite">Kaydedildi.</div>');

    const noCsrf = await post(
      {
        _api: `/v1/orgs/${ORG}/leave/policies`,
        _back: '/app',
        name: 'Başka',
        leave_type: 'other',
        annual_days: '1',
      },
      { cookie },
    );
    expect(noCsrf.status).toBe(303);
    expect(
      await env.DB.prepare("SELECT COUNT(*) AS n FROM leave_policies WHERE name = 'Başka'").first<{
        n: number;
      }>(),
    ).toEqual({ n: 0 });

    expect(
      (
        await post(
          { _api: `/v1/orgs/${ORG}/leave/policies`, _csrf: 'csrf-123' },
          { cookie, origin: 'https://evil.example' },
        )
      ).status,
    ).toBe(403);
    expect((await post({ _api: 'https://evil.example/x' }, { cookie })).status).toBe(400);
    expect((await post({ _api: '/v1/../app' }, { cookie })).status).toBe(400);
  });

  it('asks first when the script would have asked, and shows a candidate their status link', async () => {
    const confirm = await post({
      _api: `/v1/orgs/${ORG}/leave/policies`,
      _confirm: 'Emin misiniz?',
      name: 'X',
    });
    expect(confirm.status).toBe(200);
    const page = await confirm.text();
    expect(page).toContain('Emin misiniz?');
    expect(page).toContain('name="_confirmed" value="1"');

    const apply = await post(
      {
        _api: `/v1/public/orgs/posta/jobs/${jobId}/apply`,
        _back: `/careers/posta/${jobId}`,
        _success: 'Başvurunuz alındı.',
        _checkboxes: 'consent',
        full_name: 'Ali Veli',
        email: 'ali@ornek.com',
        consent: 'on',
      },
      { 'cf-connecting-ip': '203.0.113.10' },
    );
    expect(apply.status).toBe(200);
    expect(await apply.text()).toMatch(/https:\/\/hr\.2earl\.com\/careers\/status\/[A-Za-z0-9_-]+/);
  });
});

describe('daily upkeep', () => {
  it('erases archived applications past the retention period, with their messages, and audits it', async () => {
    const { runDailyUpkeep } = await import('../src/upkeep');
    const now = 2_000_000_000;
    await env.DB.prepare(
      `INSERT INTO candidates (id, org_id, job_id, full_name, email, stage, consent_at, created_at, updated_at)
       VALUES ('cand_old', ?, ?, 'Eski Aday', 'eski@ornek.com', 'archived', 1, 1, ?),
              ('cand_new', ?, ?, 'Yeni Aday', 'yeni@ornek.com', 'archived', 1, 1, ?),
              ('cand_open', ?, ?, 'Açık Aday', 'acik@ornek.com', 'interview', 1, 1, 1)`,
    )
      .bind(ORG, jobId, now - 400 * 86_400, ORG, jobId, now - 10 * 86_400, ORG, jobId)
      .run();
    await env.DB.prepare(
      `INSERT INTO candidate_messages (id, org_id, candidate_id, author_id, kind, lang, subject, body, sent_at)
       VALUES ('m1', ?, 'cand_old', 'usr_admin', 'dignified_closure', 'tr', 's', 'b', 1)`,
    )
      .bind(ORG)
      .run();
    expect(await runDailyUpkeep(env, now)).toEqual({ purged: 1 });
    const left = await env.DB.prepare('SELECT id FROM candidates WHERE org_id = ? ORDER BY id')
      .bind(ORG)
      .all();
    expect(left.results).toEqual([{ id: 'cand_new' }, { id: 'cand_open' }]);
    expect(
      await env.DB.prepare("SELECT COUNT(*) AS n FROM candidate_messages WHERE id = 'm1'").first(),
    ).toEqual({ n: 0 });
    const audit = await env.DB.prepare(
      "SELECT detail_json FROM audit_logs WHERE org_id = ? AND action = 'compliance.retention_executed'",
    )
      .bind(ORG)
      .first<{ detail_json: string }>();
    expect(JSON.parse(audit?.detail_json ?? '{}')).toEqual({
      purged_candidates: 1,
      automatic: true,
    });
  });

  it('publishes a privacy notice in both languages, linked from public pages', async () => {
    const tr = await (await exports.default.fetch('https://hr.2earl.com/privacy')).text();
    expect(tr).toContain('Gizlilik ve aydınlatma metni');
    expect(tr).toContain('Anthropic');
    const en = await (await exports.default.fetch('https://hr.2earl.com/privacy?lang=en')).text();
    expect(en).toContain('Privacy notice');
    const careers = await (
      await exports.default.fetch('https://hr.2earl.com/careers/posta')
    ).text();
    expect(careers).toContain('href="/privacy');
  });
});
