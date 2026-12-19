import { MONTH_PATTERN, RESUME_DATE_PATTERN, YEAR_PATTERN } from '@contracts/resume.ts';
import { monthIndex } from '@contracts/resume-text.ts';
import { i18n } from '@/i18n';

/**
 * Helpers for résumé dates. Stored as "YYYY-MM", or "YYYY" when only the year is known
 * (a month is never guessed), "" when unknown, and null for "Present".
 * formatMonth/formatRange feed the résumé itself, so they stay English; dateRangeError is app UI.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11,
  november: 11, dec: 12, december: 12,
};

const MIN_YEAR = 1950;
const MAX_YEAR = 2100;

function yearInRange(value: string): boolean {
  const year = Number(value.slice(0, 4));
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

/** A full month, "YYYY-MM", in a sensible year range. */
export function isValidMonth(value: string): boolean {
  return MONTH_PATTERN.test(value) && yearInRange(value);
}

/** A year alone, "YYYY", in a sensible year range. */
export function isYearOnly(value: string | null | undefined): boolean {
  return typeof value === 'string' && YEAR_PATTERN.test(value) && yearInRange(value);
}

/** Any stored résumé date: "YYYY" or "YYYY-MM", in a sensible year range. */
export function isValidDate(value: string | null | undefined): boolean {
  return typeof value === 'string' && RESUME_DATE_PATTERN.test(value) && yearInRange(value);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function build(year: number, month: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month)) return null;
  if (month < 1 || month > 12 || year < MIN_YEAR || year > MAX_YEAR) return null;
  return `${year}-${pad(month)}`;
}

/**
 * Turns what people type into a stored date. A year alone ("2022") stays "2022";
 * a month and year becomes "YYYY-MM": "2024-03", "2024-3", "03/2024", "3-2024",
 * "Mar 2024", "March, 2024", "2024/03", or a full date like "2024-03-15" (the day
 * is dropped). Returns "" for empty input and null when it can't be understood.
 */
export function parseMonthInput(raw: string): string | null {
  const text = raw.trim().toLowerCase();
  if (!text) return '';
  if (/^\d{4}$/.test(text)) {
    const year = Number(text);
    return year >= MIN_YEAR && year <= MAX_YEAR ? text : null;
  }
  let m = /^(\d{4})\s*[-/.]\s*(\d{1,2})(?:\s*[-/.]\s*\d{1,2})?$/.exec(text);
  if (m) return build(Number(m[1]), Number(m[2]));
  m = /^(\d{1,2})\s*[-/.]\s*(\d{4})$/.exec(text);
  if (m) return build(Number(m[2]), Number(m[1]));
  m = /^([a-z]+)\.?,?\s*[-/ ]?\s*(\d{4})$/.exec(text);
  if (m && MONTH_NAMES[m[1]]) return build(Number(m[2]), MONTH_NAMES[m[1]]);
  return null;
}

/** "2024-03" → "Mar 2024"; "2024" → "2024". Empty or invalid input gives "". */
export function formatMonth(value: string | null | undefined): string {
  if (!value || !isValidDate(value)) return '';
  if (isYearOnly(value)) return value;
  return `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;
}

/**
 * "Mar 2024 – Present", "Mar 2024 – Jun 2025", "2022 – 2025", "Jan 2024 – 2025",
 * "Jun 2025", or "" when nothing is known. The same date at both ends is shown once.
 */
export function formatRange(start: string, end: string | null): string {
  const s = formatMonth(start);
  const e = end === null ? 'Present' : formatMonth(end);
  if (s && e && s === e) return s;
  if (s && e) return `${s} – ${e}`;
  if (s) return s;
  return end === null ? '' : e;
}

/** Current month as "YYYY-MM". */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/** Negative if a is before b. Unknown ("") sorts last; null (Present) sorts as the latest. */
export function compareMonths(a: string | null, b: string | null): number {
  const key = (v: string | null) => (v === null ? '9999-99' : v === '' ? '0000-00' : v);
  return key(a).localeCompare(key(b));
}

/**
 * A friendly problem with a start/end pair, or null when it's fine. A year-only start
 * counts from January and a year-only end to December, so "2024-06 – 2024" is fine
 * and "2024 – 2024" is fine; "2025 – 2024-06" is not.
 */
export function dateRangeError(start: string, end: string | null, now: Date = new Date()): string | null {
  if (start && !isValidDate(start)) return i18n.t('resume:fields.month.badFormat');
  if (end && !isValidDate(end)) return i18n.t('resume:fields.month.badFormat');
  // Local time, like currentMonth: what the person sees on their calendar.
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const s = start ? monthIndex(start, 'start') : null;
  const e = end ? (isYearOnly(end) ? Number(end) * 12 + 11 : monthIndex(end, 'end')) : null;
  if (s !== null && e !== null && e < s) return i18n.t('resume:fields.month.endBeforeStart');
  if (s !== null && s > nowIdx) return i18n.t('resume:fields.month.startInFuture');
  return null;
}
