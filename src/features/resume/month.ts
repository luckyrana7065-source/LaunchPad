import { MONTH_PATTERN } from '@contracts/resume.ts';
import { i18n } from '@/i18n';

/**
 * Month helpers for résumé dates. Stored as "YYYY-MM", "" when unknown, null for "Present".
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

export function isValidMonth(value: string): boolean {
  if (!MONTH_PATTERN.test(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= MIN_YEAR && year <= MAX_YEAR;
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
 * Turns what people type into "YYYY-MM". Accepts "2024-03", "2024-3", "03/2024",
 * "3-2024", "Mar 2024", "March, 2024", "2024/03". Returns "" for empty input and
 * null when it can't be understood.
 */
export function parseMonthInput(raw: string): string | null {
  const text = raw.trim().toLowerCase();
  if (!text) return '';
  let m = /^(\d{4})\s*[-/.]\s*(\d{1,2})$/.exec(text);
  if (m) return build(Number(m[1]), Number(m[2]));
  m = /^(\d{1,2})\s*[-/.]\s*(\d{4})$/.exec(text);
  if (m) return build(Number(m[2]), Number(m[1]));
  m = /^([a-z]+)\.?,?\s*[-/ ]?\s*(\d{4})$/.exec(text);
  if (m && MONTH_NAMES[m[1]]) return build(Number(m[2]), MONTH_NAMES[m[1]]);
  return null;
}

/** "2024-03" → "Mar 2024". Empty or invalid input gives "". */
export function formatMonth(value: string | null | undefined): string {
  if (!value || !isValidMonth(value)) return '';
  return `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;
}

/** "Mar 2024 – Present", "Mar 2024 – Jun 2025", "Jun 2025", or "" when nothing is known. */
export function formatRange(start: string, end: string | null): string {
  const s = formatMonth(start);
  const e = end === null ? 'Present' : formatMonth(end);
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

/** A friendly problem with a start/end pair, or null when it's fine. */
export function dateRangeError(start: string, end: string | null, now: Date = new Date()): string | null {
  if (start && !isValidMonth(start)) return i18n.t('resume:fields.month.badFormat');
  if (end && !isValidMonth(end)) return i18n.t('resume:fields.month.badFormat');
  if (start && end && end < start) return i18n.t('resume:fields.month.endBeforeStart');
  if (start && start > currentMonth(now)) return i18n.t('resume:fields.month.startInFuture');
  return null;
}
