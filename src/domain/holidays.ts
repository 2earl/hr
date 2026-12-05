export type HolidayKind = 'religious_eid' | 'national' | 'company';

export const HOLIDAY_KINDS: readonly HolidayKind[] = ['religious_eid', 'national', 'company'];

export interface HolidayPreset {
  readonly date: string;
  readonly name: string;
  readonly kind: HolidayKind;
}

/**
 * Default Turkish National & Hijri Eid Holidays (2026–2027) so leave calculations
 * never penalize religious or national holidays.
 */
export const DEFAULT_TR_HIJRI_HOLIDAYS: readonly HolidayPreset[] = [
  { date: '2026-01-01', name: 'Yılbaşı', kind: 'national' },
  { date: '2026-03-20', name: 'Ramazan Bayramı 1. Gün', kind: 'religious_eid' },
  { date: '2026-03-21', name: 'Ramazan Bayramı 2. Gün', kind: 'religious_eid' },
  { date: '2026-03-22', name: 'Ramazan Bayramı 3. Gün', kind: 'religious_eid' },
  { date: '2026-04-23', name: 'Ulusal Egemenlik ve Çocuk Bayramı', kind: 'national' },
  { date: '2026-05-01', name: 'Emek ve Dayanışma Günü', kind: 'national' },
  { date: '2026-05-19', name: 'Atatürk’ü Anma, Gençlik ve Spor Bayramı', kind: 'national' },
  { date: '2026-05-27', name: 'Kurban Bayramı 1. Gün', kind: 'religious_eid' },
  { date: '2026-05-28', name: 'Kurban Bayramı 2. Gün', kind: 'religious_eid' },
  { date: '2026-05-29', name: 'Kurban Bayramı 3. Gün', kind: 'religious_eid' },
  { date: '2026-05-30', name: 'Kurban Bayramı 4. Gün', kind: 'religious_eid' },
  { date: '2026-07-15', name: 'Demokrasi ve Millî Birlik Günü', kind: 'national' },
  { date: '2026-08-30', name: 'Zafer Bayramı', kind: 'national' },
  { date: '2026-10-29', name: 'Cumhuriyet Bayramı', kind: 'national' },
  // 2027 (Diyanet İşleri Başkanlığı dinî günler takvimi; arefe half days are not counted).
  { date: '2027-01-01', name: 'Yılbaşı', kind: 'national' },
  { date: '2027-03-09', name: 'Ramazan Bayramı 1. Gün', kind: 'religious_eid' },
  { date: '2027-03-10', name: 'Ramazan Bayramı 2. Gün', kind: 'religious_eid' },
  { date: '2027-03-11', name: 'Ramazan Bayramı 3. Gün', kind: 'religious_eid' },
  { date: '2027-04-23', name: 'Ulusal Egemenlik ve Çocuk Bayramı', kind: 'national' },
  { date: '2027-05-01', name: 'Emek ve Dayanışma Günü', kind: 'national' },
  { date: '2027-05-16', name: 'Kurban Bayramı 1. Gün', kind: 'religious_eid' },
  { date: '2027-05-17', name: 'Kurban Bayramı 2. Gün', kind: 'religious_eid' },
  { date: '2027-05-18', name: 'Kurban Bayramı 3. Gün', kind: 'religious_eid' },
  {
    date: '2027-05-19',
    name: 'Kurban Bayramı 4. Gün · Atatürk’ü Anma, Gençlik ve Spor Bayramı',
    kind: 'religious_eid',
  },
  { date: '2027-07-15', name: 'Demokrasi ve Millî Birlik Günü', kind: 'national' },
  { date: '2027-08-30', name: 'Zafer Bayramı', kind: 'national' },
  { date: '2027-10-29', name: 'Cumhuriyet Bayramı', kind: 'national' },
];

/**
 * The leave type every organization starts with: 14 days of annual leave, the minimum under
 * Turkish Labour Law (İş Kanunu md. 53) for one to five years of service. Organizations change
 * or add types in the console.
 */
export const DEFAULT_LEAVE_POLICIES: readonly {
  readonly name: string;
  readonly leave_type: 'annual';
  readonly annual_days: number;
}[] = [{ name: 'Yıllık izin', leave_type: 'annual', annual_days: 14 }];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateHolidayInput(
  raw: Record<string, unknown>,
): { ok: true; data: HolidayPreset } | { ok: false; error: string } {
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const kind = raw.kind;

  if (!DATE_RE.test(date)) return { ok: false, error: 'invalid_date' };
  if (name.length < 2 || name.length > 120) return { ok: false, error: 'invalid_name' };
  if (typeof kind !== 'string' || !HOLIDAY_KINDS.includes(kind as HolidayKind)) {
    return { ok: false, error: 'invalid_holiday_kind' };
  }

  return { ok: true, data: { date, name, kind: kind as HolidayKind } };
}

function parseUtcDate(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

function formatUtcDate(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Counts working days between `startDate` and `endDate` (inclusive),
 * excluding Saturdays, Sundays, and any dates in `holidayDates`.
 */
export function countWorkingLeaveDays(
  startDate: string,
  endDate: string,
  holidayDates: ReadonlySet<string>,
): number {
  const startMs = parseUtcDate(startDate);
  const endMs = parseUtcDate(endDate);
  if (endMs < startMs) return 0;

  let working = 0;
  const dayMs = 86400 * 1000;
  for (let cur = startMs; cur <= endMs && working < 366; cur += dayMs) {
    const dow = new Date(cur).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (holidayDates.has(formatUtcDate(cur))) continue;
    working += 1;
  }
  return working;
}
