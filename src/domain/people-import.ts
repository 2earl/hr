import { type PersonInput, validatePersonInput } from './people';

/**
 * Importing people from a spreadsheet saved as CSV (WP-27). Pure: parsing and checking only.
 *
 * - The first row names the columns, in Turkish or English (`ad soyad` / `full_name`, `e-posta` /
 *   `email`, `unvan` / `title`, `birim` / `department`, `başlangıç` / `start_date`,
 *   `çalışma şekli` / `employment_type`, `yönetici e-postası` / `manager_email`).
 * - Commas or semicolons (Turkish Excel saves with `;`), quoted fields, `""` inside quotes.
 * - Dates as `YYYY-MM-DD` or `GG.AA.YYYY`.
 */

export const MAX_IMPORT_ROWS = 500;

export interface ImportRow {
  /** Line in the file (1 is the header). */
  line: number;
  person: PersonInput;
  managerEmail: string | null;
}

export interface ImportProblem {
  line: number;
  error: string;
}

const COLUMN: Record<string, keyof RawPerson> = {
  full_name: 'full_name',
  name: 'full_name',
  'ad soyad': 'full_name',
  'ad soyadı': 'full_name',
  adsoyad: 'full_name',
  isim: 'full_name',
  email: 'email',
  'e-mail': 'email',
  'e-posta': 'email',
  eposta: 'email',
  title: 'title',
  unvan: 'title',
  unvanı: 'title',
  department: 'department',
  birim: 'department',
  departman: 'department',
  start_date: 'start_date',
  'start date': 'start_date',
  başlangıç: 'start_date',
  'başlangıç tarihi': 'start_date',
  'ise giris': 'start_date',
  'işe giriş': 'start_date',
  employment_type: 'employment_type',
  'employment type': 'employment_type',
  'çalışma şekli': 'employment_type',
  manager_email: 'manager_email',
  'manager email': 'manager_email',
  'yönetici e-postası': 'manager_email',
  yönetici: 'manager_email',
};

const EMPLOYMENT: Record<string, string> = {
  full_time: 'full_time',
  'tam zamanlı': 'full_time',
  'tam zamanli': 'full_time',
  part_time: 'part_time',
  'yarı zamanlı': 'part_time',
  'yari zamanli': 'part_time',
  contractor: 'contractor',
  contract: 'contractor',
  sözleşmeli: 'contractor',
  sozlesmeli: 'contractor',
  intern: 'intern',
  stajyer: 'intern',
};

interface RawPerson {
  full_name: string;
  email: string;
  title: string;
  department: string;
  start_date: string;
  employment_type: string;
  manager_email: string;
}

/** Splits CSV text into rows of fields (RFC 4180 quoting; `,` or `;`). */
export function parseCsv(text: string): string[][] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const delimiter =
    (firstLine.match(/;/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const fold = (s: string) => s.trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ');

function isoDate(v: string): string {
  const s = v.trim();
  const tr = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);
  if (tr)
    return `${tr[3] ?? ''}-${(tr[2] ?? '').padStart(2, '0')}-${(tr[1] ?? '').padStart(2, '0')}`;
  return s;
}

/**
 * The people in a CSV text, and the lines that can't be imported (with why). Duplicate emails
 * within the file are refused after their first line.
 */
export function readPeopleCsv(
  text: string,
): { rows: ImportRow[]; problems: ImportProblem[] } | { error: string } {
  const table = parseCsv(text);
  if (table.length < 2) return { error: 'empty_import' };
  if (table.length - 1 > MAX_IMPORT_ROWS) return { error: 'too_many_rows' };
  const header = (table[0] ?? []).map((h) => COLUMN[fold(h)] ?? null);
  if (
    !header.includes('full_name') ||
    !header.includes('email') ||
    !header.includes('start_date')
  ) {
    return { error: 'missing_columns' };
  }
  const rows: ImportRow[] = [];
  const problems: ImportProblem[] = [];
  const seen = new Set<string>();
  table.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const raw: Partial<RawPerson> = {};
    header.forEach((key, col) => {
      if (key) raw[key] = (cells[col] ?? '').trim();
    });
    const employment = raw.employment_type ? EMPLOYMENT[fold(raw.employment_type)] : 'full_time';
    if (!employment) {
      problems.push({ line, error: 'invalid_employment_type' });
      return;
    }
    const parsed = validatePersonInput({
      full_name: raw.full_name ?? '',
      email: raw.email ?? '',
      title: raw.title ?? '',
      department: raw.department ?? '',
      start_date: isoDate(raw.start_date ?? ''),
      employment_type: employment,
    });
    if (!parsed.ok) {
      problems.push({ line, error: parsed.error });
      return;
    }
    if (seen.has(parsed.data.email)) {
      problems.push({ line, error: 'duplicate_in_file' });
      return;
    }
    seen.add(parsed.data.email);
    const manager = (raw.manager_email ?? '').trim().toLowerCase();
    rows.push({ line, person: parsed.data, managerEmail: manager || null });
  });
  return { rows, problems };
}
