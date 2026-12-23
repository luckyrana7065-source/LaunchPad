import { i18n } from '@/i18n';

// Local-time date helpers for the tracker. No Intl: Hermes on low-end Android phones may not
// ship full locale data, and English is the only language for now.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DAY_MS = 86_400_000;

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** That calendar day at a local time. */
export const atTime = (day: Date, hour: number, minute = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);

/** The last minute of a YYYY-MM-DD day, in local time; null if it isn't a real date. */
export function endOfDay(date: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59);
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

/** Whole calendar days from today to that day (negative = past). */
export function daysFromToday(d: Date, now: Date): number {
  return Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY_MS);
}

/** "3:00 PM", "9:30 AM". */
export function formatTime(d: Date): string {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Today", "Tomorrow", "Yesterday", else "Tue 30 Dec" (with the year when it isn't this year). */
export function formatDay(d: Date, now: Date = new Date()): string {
  const days = daysFromToday(d, now);
  if (days === 0) return i18n.t('jobs:dates.today');
  if (days === 1) return i18n.t('jobs:dates.tomorrow');
  if (days === -1) return i18n.t('jobs:dates.yesterday');
  const year = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

/** formatDay, plus the time when asked: "Tomorrow, 3:00 PM". '' for an invalid date. */
export function formatWhen(iso: string, opts: { withTime?: boolean } = {}, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const day = formatDay(d, now);
  return opts.withTime ? i18n.t('jobs:dates.dayAtTime', { day, time: formatTime(d) }) : day;
}

/** "December 2026". */
export const monthTitle = (year: number, month: number) => `${MONTHS_LONG[month]} ${year}`;

/** The month as weeks of 7 (Sunday first); days outside the month are null. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Follow-up shortcuts, each at 10 AM: most recruiters reply within a week or two. */
export const FOLLOW_UP_PRESETS = [
  { key: 'tomorrow', days: 1 },
  { key: 'in3', days: 3 },
  { key: 'week', days: 7 },
  { key: 'twoWeeks', days: 14 },
] as const;
export const DEFAULT_FOLLOW_UP_HOUR = 10;
/** A new interview starts at 11 AM until the person picks a time. */
export const DEFAULT_INTERVIEW_HOUR = 11;
