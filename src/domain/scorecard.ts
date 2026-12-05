/**
 * Structured, independent interviews (WP-42). The opening names what it looks for; each
 * interviewer rates those criteria on evidence, alone, before seeing anyone else's view — so the
 * first loud opinion doesn't become everyone's. Ratings describe evidence for a criterion of the
 * work, never a person's worth, and are never added up across candidates.
 */

export const MAX_CRITERIA = 8;
/** 1: no evidence seen · 2: some · 3: meets · 4: strong evidence. No middle to hide in. */
export const RATING_VALUES = [1, 2, 3, 4] as const;
export type Rating = (typeof RATING_VALUES)[number];

/** Cleans a list of criteria: 2–80 characters each, no duplicates, at most eight. */
export function validateCriteria(
  raw: unknown,
): { ok: true; data: string[] } | { ok: false; error: string } {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\r?\n/) : null;
  if (!list) return { ok: false, error: 'invalid_criteria' };
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') return { ok: false, error: 'invalid_criteria' };
    const c = item.trim().replace(/\s+/g, ' ');
    if (!c) continue;
    if (c.length < 2 || c.length > 80) return { ok: false, error: 'invalid_criteria' };
    if (!out.some((o) => o.toLocaleLowerCase('tr-TR') === c.toLocaleLowerCase('tr-TR')))
      out.push(c);
  }
  if (out.length > MAX_CRITERIA) return { ok: false, error: 'too_many_criteria' };
  return { ok: true, data: out };
}

export function parseCriteria(json: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Ratings from a review body: `ratings` as {criterion: n} or form fields `r_0`…`r_7` by the
 * criterion's position. Unrated criteria are left out; an unknown criterion or value is refused.
 */
export function readRatings(
  criteria: readonly string[],
  raw: Record<string, unknown>,
): { ok: true; data: Record<string, Rating> } | { ok: false; error: string } {
  const out: Record<string, Rating> = {};
  const put = (criterion: string, value: unknown): boolean => {
    if (value === '' || value === null || value === undefined) return true;
    const n = typeof value === 'number' ? value : Number(value);
    if (!criteria.includes(criterion) || !(RATING_VALUES as readonly number[]).includes(n)) {
      return false;
    }
    out[criterion] = n as Rating;
    return true;
  };
  if (raw.ratings !== undefined) {
    if (typeof raw.ratings !== 'object' || raw.ratings === null || Array.isArray(raw.ratings)) {
      return { ok: false, error: 'invalid_ratings' };
    }
    for (const [k, v] of Object.entries(raw.ratings as Record<string, unknown>)) {
      if (!put(k, v)) return { ok: false, error: 'invalid_ratings' };
    }
  }
  for (let i = 0; i < criteria.length; i++) {
    const v = raw[`r_${i}`];
    if (v !== undefined && !put(criteria[i] ?? '', v))
      return { ok: false, error: 'invalid_ratings' };
  }
  return { ok: true, data: out };
}

/**
 * Whether a viewer may read the others' reviews of a candidate: an assigned interviewer only
 * after writing their own; anyone else on the hiring team (they don't interview) always.
 */
export function mayReadOthersReviews(viewer: {
  isInterviewer: boolean;
  hasReviewed: boolean;
}): boolean {
  return !viewer.isInterviewer || viewer.hasReviewed;
}

/** How the reviews spread per criterion: counts of 1–4, never one number for the person. */
export function ratingSpread(
  criteria: readonly string[],
  reviews: readonly Record<string, number>[],
): { criterion: string; counts: [number, number, number, number]; rated: number }[] {
  return criteria.map((criterion) => {
    const counts: [number, number, number, number] = [0, 0, 0, 0];
    for (const r of reviews) {
      const v = r[criterion];
      if (v === 1 || v === 2 || v === 3 || v === 4) counts[v - 1] = (counts[v - 1] ?? 0) + 1;
    }
    return { criterion, counts, rated: counts.reduce((a, b) => a + b, 0) };
  });
}
