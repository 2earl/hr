/**
 * iCalendar (RFC 5545) for the private calendar link (WP-29): all-day events only, so there are
 * no time zones to get wrong.
 */

export interface CalendarEvent {
  /** Stable across refreshes, so calendar apps update an event instead of duplicating it. */
  uid: string;
  /** First day, `YYYY-MM-DD`. */
  start: string;
  /** Last day, `YYYY-MM-DD` (inclusive). */
  end: string;
  summary: string;
  tentative?: boolean;
  category?: 'leave' | 'team_leave' | 'holiday';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** RFC 5545 TEXT escaping: backslash, semicolon, comma and line breaks. */
export function icsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const utf8Length = (cp: number) => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);

/** Folds a content line at 75 octets without splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let octets = 0;
  for (const ch of line) {
    const n = utf8Length(ch.codePointAt(0) ?? 0);
    // The first line holds 75 octets; continuation lines start with a space, so 74 more.
    const limit = parts.length === 0 ? 75 : 74;
    if (octets + n > limit) {
      parts.push(current);
      current = '';
      octets = 0;
    }
    current += ch;
    octets += n;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const compact = (iso: string) => iso.replace(/-/g, '');

function nextDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + 1)).toISOString().slice(0, 10);
}

/** A calendar document; `stampUnixS` is when it was generated. */
export function buildIcs(input: {
  name: string;
  stampUnixS: number;
  events: readonly CalendarEvent[];
}): string {
  const stamp = `${new Date(input.stampUnixS * 1000).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//2earl//HR//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(input.name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const e of input.events) {
    if (!DATE_RE.test(e.start) || !DATE_RE.test(e.end) || e.end < e.start) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${icsText(e.uid)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.start)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(e.end))}`,
      `SUMMARY:${icsText(e.summary)}`,
      'TRANSP:TRANSPARENT',
      `STATUS:${e.tentative ? 'TENTATIVE' : 'CONFIRMED'}`,
    );
    if (e.category) lines.push(`CATEGORIES:${e.category.toUpperCase()}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
