/**
 * The promise report (WP-28): how well the organization kept the promises HR makes on its behalf —
 * to candidates, to new people and to everyone asking for time off. Organization-level only: it
 * counts promises, never ranks people, so nothing here takes a person or manager ID.
 */

const DAY_S = 86_400;

export interface Ratio {
  kept: number;
  of: number;
  /** Whole percent, or `null` when there was nothing to keep. */
  percent: number | null;
}

export interface PromiseReport {
  windowDays: number;
  candidates: {
    /** Applicants in the window answered within the organization's SLA. */
    answeredInTime: Ratio;
    /** Median days from application to the first answer, for those answered. */
    medianDaysToAnswer: number | null;
    /** Applicants waiting past the SLA right now. */
    waitingPastSla: number;
  };
  /** Applicants closed in the window who were told so with a written message. */
  closuresWithMessage: Ratio;
  /** 30/60/90-day check-ins that fell due in the window and were held within a week. */
  checkinsOnTime: Ratio;
  /** Check-ins in the window where the person said the organization kept its promises. */
  promisesKeptSaid: Ratio;
  /** Covenants (of all time) acknowledged by both sides. */
  covenantsMutual: Ratio;
  leave: {
    /** Requests made in the window decided within `leaveDecisionDays`. */
    decidedInTime: Ratio;
    medianDaysToDecide: number | null;
    /** Requests waiting longer than `leaveDecisionDays` right now. */
    waitingTooLong: number;
  };
}

export interface PromiseReportInput {
  /** Unix seconds. */
  now: number;
  windowDays: number;
  slaDays: number;
  leaveDecisionDays: number;
  candidates: readonly {
    createdAt: number;
    firstAnswerAt: number | null;
    open: boolean;
  }[];
  closures: readonly { withMessage: boolean }[];
  /** Check-ins due on `due` (`YYYY-MM-DD`), with the day one was recorded for that milestone. */
  checkins: readonly { due: string; heldOn: string | null }[];
  checkinVerdicts: readonly { orgKept: boolean }[];
  covenants: readonly { manager: boolean; person: boolean }[];
  leave: readonly { createdAt: number; decidedAt: number | null }[];
}

export function ratio(kept: number, of: number): Ratio {
  return { kept, of, percent: of === 0 ? null : Math.round((kept / of) * 100) };
}

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const m =
    sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return Math.round(m * 10) / 10;
}

const isoDay = (unixS: number) => new Date(unixS * 1000).toISOString().slice(0, 10);
const dayDiff = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (DAY_S * 1000));

export function buildPromiseReport(input: PromiseReportInput): PromiseReport {
  const { now, slaDays, leaveDecisionDays } = input;
  const since = now - input.windowDays * DAY_S;
  const today = isoDay(now);
  const sinceDay = isoDay(since);

  // Candidates: the clock starts at the application; an open one past the SLA is still owed.
  const sla = slaDays * DAY_S;
  const inWindow = input.candidates.filter((c) => c.createdAt >= since);
  const settled = inWindow.filter((c) => c.firstAnswerAt !== null || now - c.createdAt > sla);
  const answeredInTime = settled.filter(
    (c) => c.firstAnswerAt !== null && c.firstAnswerAt - c.createdAt <= sla,
  ).length;
  const answerDays = inWindow.flatMap((c) =>
    c.firstAnswerAt === null ? [] : [(c.firstAnswerAt - c.createdAt) / DAY_S],
  );
  const waitingPastSla = input.candidates.filter(
    (c) => c.open && c.firstAnswerAt === null && now - c.createdAt > sla,
  ).length;

  // Check-ins: only milestones already due count; a week's grace to hold them.
  const due = input.checkins.filter((k) => k.due >= sinceDay && k.due <= today);
  const graceDays = 7;
  const settledCheckins = due.filter((k) => k.heldOn !== null || dayDiff(k.due, today) > graceDays);
  const onTime = settledCheckins.filter(
    (k) => k.heldOn !== null && dayDiff(k.due, k.heldOn) <= graceDays,
  ).length;

  // Leave: decided within the promised days; a pending one counts once its days have run out.
  const limit = leaveDecisionDays * DAY_S;
  const leaveInWindow = input.leave.filter((l) => l.createdAt >= since);
  const leaveSettled = leaveInWindow.filter(
    (l) => l.decidedAt !== null || now - l.createdAt > limit,
  );
  const leaveInTime = leaveSettled.filter(
    (l) => l.decidedAt !== null && l.decidedAt - l.createdAt <= limit,
  ).length;

  return {
    windowDays: input.windowDays,
    candidates: {
      answeredInTime: ratio(answeredInTime, settled.length),
      medianDaysToAnswer: median(answerDays),
      waitingPastSla,
    },
    closuresWithMessage: ratio(
      input.closures.filter((c) => c.withMessage).length,
      input.closures.length,
    ),
    checkinsOnTime: ratio(onTime, settledCheckins.length),
    promisesKeptSaid: ratio(
      input.checkinVerdicts.filter((v) => v.orgKept).length,
      input.checkinVerdicts.length,
    ),
    covenantsMutual: ratio(
      input.covenants.filter((c) => c.manager && c.person).length,
      input.covenants.length,
    ),
    leave: {
      decidedInTime: ratio(leaveInTime, leaveSettled.length),
      medianDaysToDecide: median(
        leaveInWindow.flatMap((l) =>
          l.decidedAt === null ? [] : [(l.decidedAt - l.createdAt) / DAY_S],
        ),
      ),
      waitingTooLong: input.leave.filter((l) => l.decidedAt === null && now - l.createdAt > limit)
        .length,
    },
  };
}
