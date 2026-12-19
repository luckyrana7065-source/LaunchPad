import type { JobSummary } from '@contracts/job';
import { formatLpa } from '@/features/career/components/format';
import { i18n } from '@/i18n';

type SalaryFields = Pick<JobSummary, 'salary_min' | 'salary_max' | 'salary_currency' | 'salary_period'>;

const positive = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null);

/** Groups digits Indian-style (12,50,000) or internationally (1,250,000), without Intl. */
export function groupDigits(n: number, indian: boolean): string {
  const s = String(Math.round(n));
  if (!indian || s.length <= 3) return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/** Compact rupees for monthly pay: ₹800, ₹25k, ₹1.2L. */
function compactInr(n: number): string {
  if (n >= 100_000) return `₹${Math.round(n / 10_000) / 10}L`;
  if (n >= 1_000) return `₹${Math.round(n / 100) / 10}k`;
  return `₹${Math.round(n)}`;
}

function range(lo: string | null, hi: string | null): string | null {
  // "₹15k–20k", not "₹15k–₹20k"
  if (lo && hi) return lo === hi ? lo : `${lo}–${lo.startsWith('₹') ? hi.replace(/^₹/, '') : hi}`;
  if (lo) return `${lo}+`;
  if (hi) return i18n.t('jobs:format.upTo', { amount: hi });
  return null;
}

/** "₹25k/month": the amount with its pay period; unchanged when the period is unknown. */
function perPeriod(amount: string, period: string): string {
  return period === 'year' || period === 'month' || period === 'hour' ? i18n.t(`jobs:format.per.${period}`, { amount }) : amount;
}

/**
 * Salary as a person would say it: yearly INR in LPA ("₹5–8 LPA"), monthly
 * INR compact ("₹25k/month"), anything else with its currency code
 * ("USD 60,000–80,000/year"). null when no amount is known.
 */
export function formatSalary(job: SalaryFields): string | null {
  const min = positive(job.salary_min);
  const max = positive(job.salary_max);
  if (min == null && max == null) return null;
  const currency = (job.salary_currency ?? '').trim().toUpperCase() || 'INR';
  const period = job.salary_period ?? 'unknown';

  if (currency === 'INR') {
    if (period === 'year') return formatLpa(min, max);
    if (period === 'month' || period === 'hour') {
      const r = range(min != null ? compactInr(min) : null, max != null ? compactInr(max) : null);
      return r && perPeriod(r, period);
    }
    return range(min != null ? `₹${groupDigits(min, true)}` : null, max != null ? `₹${groupDigits(max, true)}` : null);
  }
  const r = range(min != null ? groupDigits(min, false) : null, max != null ? groupDigits(max, false) : null);
  return r && perPeriod(`${currency} ${r}`, period);
}

/** "Freshers", "Freshers welcome", "0–2 yrs", "2+ yrs", "Up to 3 yrs", or null. */
export function formatExperience(min: number | null | undefined, max: number | null | undefined): string | null {
  const lo = typeof min === 'number' && Number.isFinite(min) && min >= 0 ? min : null;
  const hi = typeof max === 'number' && Number.isFinite(max) && max >= 0 ? max : null;
  if (lo === 0 && (hi === 0 || hi == null)) return hi === 0 ? i18n.t('jobs:format.freshers') : i18n.t('jobs:format.freshersWelcome');
  if (lo != null && hi != null) return lo === hi ? i18n.t('jobs:format.years', { count: lo }) : i18n.t('jobs:format.yearsRange', { min: lo, count: hi });
  if (lo != null) return i18n.t('jobs:format.yearsMin', { min: lo });
  if (hi != null) return i18n.t('jobs:format.yearsUpTo', { count: hi });
  return null;
}

/** Display label for a stored work_mode ("On-site", "Remote", "Hybrid"); null when unknown. */
export function workModeLabel(mode: string): string | null {
  return mode === 'onsite' || mode === 'remote' || mode === 'hybrid' ? i18n.t(`jobs:workMode.${mode}`) : null;
}

const EMPLOYMENT_TYPES_SHOWN = ['full_time', 'part_time', 'internship', 'contract', 'temporary'] as const;

/** Display label for a stored employment_type ("Full-time"…); null when unknown. */
export function employmentLabel(type: string): string | null {
  const known = EMPLOYMENT_TYPES_SHOWN.find((t) => t === type);
  return known ? i18n.t(`jobs:employment.${known}`) : null;
}

// Month names stay as in en-IN dates in every language ("12 Nov").
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "31 Dec" (or "31 Dec 2027" in another year) from YYYY-MM-DD; null if invalid. */
export function formatDeadline(date: string | null | undefined, now: Date = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${d} ${MONTHS[mo - 1]}${y !== now.getFullYear() ? ` ${y}` : ''}`;
}

/** "Today", "Yesterday", "3 days ago", "12 Nov" for list rows. */
export function formatAddedAt(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(new Date(t))) / 86_400_000);
  if (days <= 0) return i18n.t('jobs:format.today');
  if (days === 1) return i18n.t('jobs:format.yesterday');
  if (days < 7) return i18n.t('jobs:format.daysAgo', { count: days });
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

/** One-line verdict under the fit ring. */
export function fitVerdict(score: number): { title: string; body: string } {
  const band = score >= 75 ? 'strong' : score >= 55 ? 'good' : score >= 35 ? 'stretch' : 'longShot';
  return { title: i18n.t(`jobs:verdict.${band}.title`), body: i18n.t(`jobs:verdict.${band}.body`) };
}
