import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import { buildPromiseReport, median } from '../src/domain/promise-report';

/** WP-28: the organization's promise report — counts promises, never ranks people. */
const DAY = 86_400;
const NOW = Date.UTC(2026, 11, 5) / 1000;

const base = {
  now: NOW,
  windowDays: 90,
  slaDays: 7,
  leaveDecisionDays: 3,
  candidates: [],
  closures: [],
  checkins: [],
  checkinVerdicts: [],
  covenants: [],
  leave: [],
};

describe('building the promise report', () => {
  it('counts a candidate promise once it is kept or its deadline has passed', () => {
    const report = buildPromiseReport({
      ...base,
      candidates: [
        { createdAt: NOW - 20 * DAY, firstAnswerAt: NOW - 18 * DAY, open: true }, // kept, 2 days
        { createdAt: NOW - 20 * DAY, firstAnswerAt: NOW - 10 * DAY, open: false }, // late, 10 days
        { createdAt: NOW - 9 * DAY, firstAnswerAt: null, open: true }, // missed, still waiting
        { createdAt: NOW - 2 * DAY, firstAnswerAt: null, open: true }, // not due yet
        { createdAt: NOW - 200 * DAY, firstAnswerAt: null, open: false }, // outside the window
      ],
    });
    expect(report.candidates.answeredInTime).toEqual({ kept: 1, of: 3, percent: 33 });
    expect(report.candidates.medianDaysToAnswer).toBe(6);
    expect(report.candidates.waitingPastSla).toBe(1);
  });

  it('gives check-ins a week of grace and leave requests their promised days', () => {
    const report = buildPromiseReport({
      ...base,
      checkins: [
        { due: '2026-11-01', heldOn: '2026-11-05' }, // on time
        { due: '2026-11-01', heldOn: '2026-11-20' }, // late
        { due: '2026-11-10', heldOn: null }, // missed
        { due: '2026-12-02', heldOn: null }, // still in its week
        { due: '2027-01-01', heldOn: null }, // not due
      ],
      leave: [
        { createdAt: NOW - 10 * DAY, decidedAt: NOW - 9 * DAY },
        { createdAt: NOW - 10 * DAY, decidedAt: NOW - 2 * DAY },
        { createdAt: NOW - 5 * DAY, decidedAt: null },
        { createdAt: NOW - 1 * DAY, decidedAt: null },
      ],
      covenants: [
        { manager: true, person: true },
        { manager: true, person: false },
      ],
      checkinVerdicts: [{ orgKept: true }, { orgKept: true }, { orgKept: false }],
    });
    expect(report.checkinsOnTime).toEqual({ kept: 1, of: 3, percent: 33 });
    expect(report.leave.decidedInTime).toEqual({ kept: 1, of: 3, percent: 33 });
    expect(report.leave.medianDaysToDecide).toBe(4.5);
    expect(report.leave.waitingTooLong).toBe(1);
    expect(report.covenantsMutual.percent).toBe(50);
    expect(report.promisesKeptSaid.percent).toBe(67);
  });

  it('says nothing was due rather than inventing a score', () => {
    const report = buildPromiseReport(base);
    expect(report.candidates.answeredInTime.percent).toBeNull();
    expect(report.leave.medianDaysToDecide).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
  });
});

const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
};
const ORG = 'org_rep';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const req = (path: string, body: unknown) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { authorization: ADMIN, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const page = (cookie: string) =>
  exports.default.fetch('https://hr.2earl.com/app?tab=report', { headers: { cookie } });

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM leave_requests; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await req('/v1/orgs', { id: ORG, name: 'Rapor A.Ş.', slug: 'rapor' });
});

describe('the promise report page', () => {
  it('shows organization-level figures without any names', async () => {
    await req(`/v1/orgs/${ORG}/people`, {
      full_name: 'Gizli İsim',
      email: 'gizli@ornek.com',
      start_date: '2026-09-01',
    });
    const cookie = await consoleCookie('usr_admin', ORG);
    const res = await page(cookie);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Söz karnesi');
    expect(html).toContain('30/60/90');
    expect(html).not.toContain('Gizli İsim');
    expect(html).not.toContain('gizli@ornek.com');
  });

  it('is only for organization admins and people stewards', async () => {
    const cookie = await consoleCookie('usr_admin', ORG);
    await login.testDeny('hr:org.admin');
    await login.testDeny('hr:people.write');
    expect((await page(cookie)).status).toBe(403);
  });
});
