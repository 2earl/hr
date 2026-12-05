/**
 * Who may see and act on a person's trust ledger: Amanah covenants, Shura check-ins and
 * Naseehah reviews (DESIGN §4, WP-13).
 *
 * The ledger is about one person. Counsel given in private stays private (sirr): an HR role
 * that only reads the directory does not open it. The person always sees their own ledger and
 * speaks for themselves; nobody else can acknowledge, reflect or answer in their name.
 */

export interface LedgerViewer {
  /** The caller's login subject ID. */
  subjectId: string;
  /** Service accounts never act as a person. */
  isUser: boolean;
  /** Holds `hr:people.write` for this person (people admins, organization owners). */
  holdsPeopleWrite: boolean;
}

export interface LedgerPerson {
  /** The person's login user ID, when their HR record is linked to an account. */
  userId: string | null;
  /** Their manager's login user ID, when the manager's record is linked. */
  managerUserId: string | null;
}

export interface LedgerCapacities {
  /** The caller is this person. */
  self: boolean;
  /** The caller is this person's manager. */
  manager: boolean;
  /** The caller looks after people records (`hr:people.write`). */
  steward: boolean;
}

export function ledgerCapacities(viewer: LedgerViewer, person: LedgerPerson): LedgerCapacities {
  const self = viewer.isUser && person.userId !== null && person.userId === viewer.subjectId;
  const manager =
    viewer.isUser &&
    !self &&
    person.managerUserId !== null &&
    person.managerUserId === viewer.subjectId;
  return { self, manager, steward: viewer.holdsPeopleWrite };
}

/** Covenants and check-ins: the person, their manager, and people stewards. */
export function canReadLedger(c: LedgerCapacities): boolean {
  return c.self || c.manager || c.steward;
}

/**
 * A Naseehah review: the person, the one who wrote it, and people stewards. A manager who did
 * not write it does not read it.
 */
export function canReadNaseehah(
  c: LedgerCapacities,
  viewer: LedgerViewer,
  review: { author_id: string },
): boolean {
  return c.self || c.steward || review.author_id === viewer.subjectId;
}

/**
 * Covenants, check-ins and reviews are recorded about someone else. A covenant one writes for
 * oneself is not mutual, a check-in one holds with oneself is not shura, and counsel one gives
 * oneself is not naseehah.
 */
export function canRecordAbout(c: LedgerCapacities): boolean {
  return !c.self;
}

export type CovenantParty = 'person' | 'manager';

/**
 * Only the person acknowledges as the person. The organization's side is acknowledged by the
 * person's manager or a people steward, never by the person themself.
 */
export function canAcknowledgeCovenant(c: LedgerCapacities, party: CovenantParty): boolean {
  if (party === 'person') return c.self;
  return !c.self && (c.manager || c.steward);
}

/** Reflections on a review and the person's side of a check-in are the person's own words. */
export function canSpeakAsPerson(c: LedgerCapacities): boolean {
  return c.self;
}

export interface CheckinResponseInput {
  org_kept_promises: boolean;
  note: string;
}

/** The person's own answer to "did the organization keep its promises to you?". */
export function validateCheckinResponse(
  raw: Record<string, unknown>,
): { ok: true; data: CheckinResponseInput } | { ok: false; error: string } {
  if (typeof raw.org_kept_promises !== 'boolean') {
    return { ok: false, error: 'invalid_org_kept_promises' };
  }
  const note = typeof raw.note === 'string' ? raw.note.trim() : '';
  if (note.length > 3000) return { ok: false, error: 'invalid_note' };
  return { ok: true, data: { org_kept_promises: raw.org_kept_promises, note } };
}

/** Acknowledging a review means the person read it; a reflection in their own words is optional. */
export function validateReflection(
  raw: Record<string, unknown>,
): { ok: true; data: { person_reflection: string } } | { ok: false; error: string } {
  if (raw.person_reflection !== undefined && typeof raw.person_reflection !== 'string') {
    return { ok: false, error: 'invalid_person_reflection' };
  }
  const reflection = typeof raw.person_reflection === 'string' ? raw.person_reflection.trim() : '';
  if (reflection.length > 4000) {
    return { ok: false, error: 'invalid_person_reflection' };
  }
  return { ok: true, data: { person_reflection: reflection } };
}

export type ScheduledMilestone = 'day_30' | 'day_60' | 'day_90';

export interface DueCheckin {
  milestone: ScheduledMilestone;
  /** `YYYY-MM-DD`. */
  due: string;
  late: boolean;
}

const MILESTONE_DAYS: readonly [ScheduledMilestone, number][] = [
  ['day_30', 30],
  ['day_60', 60],
  ['day_90', 90],
];

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const ms = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * The 30/60/90-day check-ins still owed to a person: those not yet recorded whose day has come
 * or comes within `horizonDays` of `today` (both `YYYY-MM-DD`), and is no more than 90 days past.
 * Late ones are marked.
 */
/** The 30/60/90-day check-in days for someone who started on `startDate`. */
export function milestoneDueDates(
  startDate: string,
): { milestone: ScheduledMilestone; due: string }[] {
  return MILESTONE_DAYS.map(([milestone, days]) => ({ milestone, due: addDays(startDate, days) }));
}

export function dueCheckins(
  startDate: string,
  today: string,
  recorded: ReadonlySet<string>,
  horizonDays = 14,
): DueCheckin[] {
  const horizon = addDays(today, horizonDays);
  // A milestone missed long ago is history, not a reminder.
  const oldest = addDays(today, -90);
  const out: DueCheckin[] = [];
  for (const [milestone, days] of MILESTONE_DAYS) {
    if (recorded.has(milestone)) continue;
    const due = addDays(startDate, days);
    if (due > horizon || due < oldest) continue;
    out.push({ milestone, due, late: due < today });
  }
  return out;
}
