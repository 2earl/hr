import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import { buildIcs, foldLine, icsText } from '../src/domain/ics';

/** WP-29: a private calendar link per person. */
const login = env.AUTHZ as unknown as { testReset(): Promise<void> };
const ORG = 'org_cal';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const AYSE = `Bearer t:usr_ayse:${ORG}:hr:console`;
const call = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined && method === 'POST' ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const fetchFeed = (url: string) => exports.default.fetch(url);

let ids: Record<string, string> = {};

async function leave(personId: string, start: string, end: string, status: string) {
  const policy = await env.DB.prepare('SELECT id FROM leave_policies WHERE org_id = ?')
    .bind(ORG)
    .first<{ id: string }>();
  await env.DB.prepare(
    `INSERT INTO leave_requests (id, org_id, person_id, policy_id, start_date, end_date, days, status, reason, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'özel sebep', 1, 1)`,
  )
    .bind(`lr_${personId}_${start}`, ORG, personId, policy?.id, start, end, status)
    .run();
}

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM calendar_feeds; DELETE FROM console_sessions; DELETE FROM leave_requests; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Takvim A.Ş.', slug: 'takvim' });
  const add = async (body: Record<string, unknown>) =>
    ((await (await call(ADMIN, `/v1/orgs/${ORG}/people`, body)).json()) as { id: string }).id;
  ids = {};
  ids.mehmet = await add({ full_name: 'Mehmet Demir', email: 'm@t.org', start_date: '2024-01-01' });
  ids.ayse = await add({
    full_name: 'Ayşe Kaya',
    email: 'a@t.org',
    start_date: '2024-01-01',
    user_id: 'usr_ayse',
    manager_id: ids.mehmet,
  });
  ids.can = await add({
    full_name: 'Can Er',
    email: 'c@t.org',
    start_date: '2024-01-01',
    manager_id: ids.mehmet,
  });
  ids.zeki = await add({ full_name: 'Zeki Uzak', email: 'z@t.org', start_date: '2024-01-01' });
});

describe('iCalendar output', () => {
  it('escapes text and folds long lines without splitting characters', () => {
    expect(icsText('a,b;c\\d\ne')).toBe(['a', ',b', ';c', '\\d', 'ne'].join('\\'));
    const folded = foldLine(`SUMMARY:${'ş'.repeat(80)}`);
    for (const line of folded.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, '')).toBe(`SUMMARY:${'ş'.repeat(80)}`);
    const ics = buildIcs({
      name: 'X',
      stampUnixS: 0,
      events: [{ uid: 'u1', start: '2026-12-31', end: '2026-12-31', summary: 'Yılbaşı' }],
    });
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});

describe('the private calendar link', () => {
  it('shows own leave, the team’s approved leave by name only, and holidays — nothing else', async () => {
    const res = await call(AYSE, `/v1/orgs/${ORG}/me/calendar-feed`, {});
    expect(res.status).toBe(201);
    const { url } = (await res.json()) as { url: string };
    expect(url).toMatch(/^https:\/\/hr\.2earl\.com\/calendar\/[A-Za-z0-9_-]{43}\.ics$/);

    await leave(ids.ayse ?? '', '2026-12-20', '2026-12-22', 'pending');
    await leave(ids.can ?? '', '2026-12-10', '2026-12-11', 'approved');
    await leave(ids.can ?? '', '2026-12-15', '2026-12-15', 'pending');
    await leave(ids.mehmet ?? '', '2026-12-28', '2026-12-28', 'approved');
    await leave(ids.zeki ?? '', '2026-12-12', '2026-12-12', 'approved');

    const feed = await fetchFeed(url);
    expect(feed.status).toBe(200);
    expect(feed.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    const ics = await feed.text();
    expect(ics).toContain('SUMMARY:İzin: Yıllık izin (onay bekliyor)');
    expect(ics).toContain('STATUS:TENTATIVE');
    expect(ics).toContain('SUMMARY:Can Er izinde');
    expect(ics).toContain('SUMMARY:Mehmet Demir izinde');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270101'); // a holiday
    expect(ics).not.toContain('Zeki'); // not on the team
    expect(ics).not.toContain('20261215'); // a teammate's pending request
    expect(ics).not.toContain('sebep'); // never why
  });

  it('replacing or turning off the link stops the old one; the secret is stored only as a hash', async () => {
    const first = (
      (await (await call(AYSE, `/v1/orgs/${ORG}/me/calendar-feed`, {})).json()) as {
        url: string;
      }
    ).url;
    const secret = first.split('/calendar/')[1]?.replace('.ics', '') ?? '';
    const stored = await env.DB.prepare('SELECT token_hash FROM calendar_feeds').all<{
      token_hash: string;
    }>();
    expect(stored.results).toHaveLength(1);
    expect(stored.results[0]?.token_hash).not.toContain(secret);

    const second = (
      (await (await call(AYSE, `/v1/orgs/${ORG}/me/calendar-feed`, {})).json()) as {
        url: string;
      }
    ).url;
    expect((await fetchFeed(first)).status).toBe(404);
    expect((await fetchFeed(second)).status).toBe(200);

    expect((await call(AYSE, `/v1/orgs/${ORG}/me/calendar-feed`, {}, 'DELETE')).status).toBe(200);
    expect((await fetchFeed(second)).status).toBe(404);
    expect((await fetchFeed('https://hr.2earl.com/calendar/short.ics')).status).toBe(404);
  });

  it('stops working when the record is unlinked from the account, and needs a record to start', async () => {
    const { url } = (await (await call(AYSE, `/v1/orgs/${ORG}/me/calendar-feed`, {})).json()) as {
      url: string;
    };
    await env.DB.prepare('UPDATE people SET user_id = NULL WHERE id = ?').bind(ids.ayse).run();
    expect((await fetchFeed(url)).status).toBe(404);
    expect((await call(ADMIN, `/v1/orgs/${ORG}/me/calendar-feed`, {})).status).toBe(404);
  });

  it('is offered on “My record”', async () => {
    const cookie = await consoleCookie('usr_ayse', ORG);
    const html = await (
      await exports.default.fetch('https://hr.2earl.com/app?tab=me', { headers: { cookie } })
    ).text();
    expect(html).toContain(`/v1/orgs/${ORG}/me/calendar-feed`);
    expect(html).toContain('data-reveal=');
  });
});
