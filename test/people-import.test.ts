import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import { readPeopleCsv } from '../src/domain/people-import';

/** WP-27: bring an existing team in from a spreadsheet. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
};

const ORG = 'org_imp';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const req = (token: string, path: string, body?: unknown) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const importCsv = (csv: string, token = ADMIN) =>
  req(token, `/v1/orgs/${ORG}/people/import`, { csv });

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await req(ADMIN, '/v1/orgs', { id: ORG, name: 'İthalat A.Ş.', slug: 'ithalat' });
});

describe('reading a people CSV', () => {
  it('accepts Turkish headers, semicolons, quotes, a BOM and dd.mm.yyyy dates', () => {
    const csv =
      '﻿Ad Soyad;E-posta;Unvan;Birim;Başlangıç;Çalışma şekli;Yönetici e-postası\n' +
      '"Kaya, Ayşe";AYSE@ornek.com;Tasarımcı;Tasarım;01.12.2026;yarı zamanlı;mehmet@ornek.com\n' +
      'Mehmet Demir;mehmet@ornek.com;Yönetici;Tasarım;15.11.2026;tam zamanlı;\n';
    const read = readPeopleCsv(csv);
    if ('error' in read) throw new Error(read.error);
    expect(read.problems).toEqual([]);
    expect(read.rows.map((r) => r.person.full_name)).toEqual(['Kaya, Ayşe', 'Mehmet Demir']);
    expect(read.rows[0]?.person.email).toBe('ayse@ornek.com');
    expect(read.rows[0]?.person.start_date).toBe('2026-12-01');
    expect(read.rows[0]?.person.employment_type).toBe('part_time');
    expect(read.rows[0]?.managerEmail).toBe('mehmet@ornek.com');
  });

  it('names the line of every broken row and refuses files without the required columns', () => {
    const read = readPeopleCsv(
      'full_name,email,start_date\nAli Ak,a@x.com,2026-01-01\nBora Su,not-an-email,2026-01-01\nCan Er,a@x.com,2026-01-01\nDeniz Ay,d@x.com,yesterday\n',
    );
    if ('error' in read) throw new Error(read.error);
    expect(read.rows).toHaveLength(1);
    expect(read.problems.map((p) => p.line)).toEqual([3, 4, 5]);
    expect(read.problems.find((p) => p.line === 4)?.error).toBe('duplicate_in_file');
    expect(readPeopleCsv('name,phone\nA,1\n')).toEqual({ error: 'missing_columns' });
    expect(readPeopleCsv('  \n')).toEqual({ error: 'empty_import' });
  });
});

describe('importing people', () => {
  it('adds new people with onboarding tasks, links managers listed below their reports, skips known emails', async () => {
    await req(ADMIN, `/v1/orgs/${ORG}/people`, {
      full_name: 'Var Olan',
      email: 'var@ornek.com',
      start_date: '2026-01-01',
    });
    const res = await importCsv(
      'full_name,email,title,start_date,manager_email\n' +
        'Ayşe Kaya,ayse@ornek.com,Tasarımcı,2026-12-01,mehmet@ornek.com\n' +
        'Var Olan,var@ornek.com,,2026-12-01,\n' +
        'Mehmet Demir,mehmet@ornek.com,Yönetici,2026-11-15,\n' +
        'Kayıp Yönetici,kayip@ornek.com,,2026-11-15,yok@ornek.com\n',
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      imported: number;
      problems: { line: number; error: string }[];
      message: string;
    };
    expect(body.imported).toBe(3);
    expect(body.problems).toEqual([
      { line: 3, error: 'already_exists' },
      { line: 5, error: 'manager_not_found' },
    ]);
    expect(body.message).toContain('3');

    const people = await env.DB.prepare(
      'SELECT p.email, m.email AS manager FROM people p LEFT JOIN people m ON m.id = p.manager_id WHERE p.org_id = ? ORDER BY p.email',
    )
      .bind(ORG)
      .all<{ email: string; manager: string | null }>();
    expect(people.results).toEqual([
      { email: 'ayse@ornek.com', manager: 'mehmet@ornek.com' },
      { email: 'kayip@ornek.com', manager: null },
      { email: 'mehmet@ornek.com', manager: null },
      { email: 'var@ornek.com', manager: null },
    ]);
    const tasks = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM onboarding_tasks t JOIN people p ON p.id = t.person_id WHERE p.email = 'ayse@ornek.com'",
    ).first<{ n: number }>();
    expect(tasks?.n).toBeGreaterThan(0);

    const audit = await env.DB.prepare(
      "SELECT detail_json FROM audit_logs WHERE org_id = ? AND action = 'people.imported'",
    )
      .bind(ORG)
      .first<{ detail_json: string }>();
    expect(JSON.parse(audit?.detail_json ?? '{}')).toEqual({ imported: 3, skipped: 2 });
    expect(audit?.detail_json).not.toContain('@');
  });

  it('is closed to people without people.write and reports unreadable files', async () => {
    await login.testDeny('hr:people.write');
    expect((await importCsv('full_name,email,start_date\nA,a@x.com,2026-01-01\n')).status).toBe(
      403,
    );
    await login.testReset();
    const bad = await importCsv('name,phone\nA,1\n');
    expect(bad.status).toBe(422);
    expect(((await bad.json()) as { error: string }).error).toBe('missing_columns');
  });

  it('shows the import panel on the team page for stewards only', async () => {
    const cookie = await consoleCookie('usr_admin', ORG);
    const html = await (
      await exports.default.fetch(`https://hr.2earl.com/app?tab=people`, { headers: { cookie } })
    ).text();
    expect(html).toContain(`/v1/orgs/${ORG}/people/import`);
    await login.testDeny('hr:people.write');
    const other = await (
      await exports.default.fetch(`https://hr.2earl.com/app?tab=people`, { headers: { cookie } })
    ).text();
    expect(other).not.toContain('/people/import');
  });
});
