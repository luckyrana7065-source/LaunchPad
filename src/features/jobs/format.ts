import type { JobSummary } from '@contracts/job';
import { formatLpa } from '@/features/career/components/format';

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
  if (hi) return `Up to ${hi}`;
  return null;
}

const PERIOD_SUFFIX: Record<string, string> = { year: '/year', month: '/month', hour: '/hour' };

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
      return r && `${r}${PERIOD_SUFFIX[period]}`;
    }
    return range(min != null ? `₹${groupDigits(min, true)}` : null, max != null ? `₹${groupDigits(max, true)}` : null);
  }
  const r = range(min != null ? groupDigits(min, false) : null, max != null ? groupDigits(max, false) : null);
  return r && `${currency} ${r}${PERIOD_SUFFIX[period] ?? ''}`;
}

const yrs = (n: number) => `${n} ${n === 1 ? 'yr' : 'yrs'}`;

/** "Freshers", "Freshers welcome", "0–2 yrs", "2+ yrs", "Up to 3 yrs", or null. */
export function formatExperience(min: number | null | undefined, max: number | null | undefined): string | null {
  const lo = typeof min === 'number' && Number.isFinite(min) && min >= 0 ? min : null;
  const hi = typeof max === 'number' && Number.isFinite(max) && max >= 0 ? max : null;
  if (lo === 0 && (hi === 0 || hi == null)) return hi === 0 ? 'Freshers' : 'Freshers welcome';
  if (lo != null && hi != null) return lo === hi ? yrs(lo) : `${lo}–${yrs(hi)}`;
  if (lo != null) return `${lo}+ yrs`;
  if (hi != null) return `Up to ${yrs(hi)}`;
  return null;
}

export const WORK_MODE_LABELS: Record<string, string | null> = { onsite: 'On-site', remote: 'Remote', hybrid: 'Hybrid', unknown: null };
export const EMPLOYMENT_LABELS: Record<string, string | null> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
  temporary: 'Temporary',
  unknown: null,
};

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
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

/** One-line verdict under the fit ring. */
export function fitVerdict(score: number): { title: string; body: string } {
  if (score >= 75) return { title: 'Strong match', body: 'You tick most of the boxes. Go for it!' };
  if (score >= 55) return { title: 'Good match', body: 'A few gaps to close, but you’re in the running.' };
  if (score >= 35) return { title: 'Stretch role', body: 'Worth a shot if you can close the gaps below.' };
  return { title: 'Long shot for now', body: 'See what’s missing below. It’s a good learning list.' };
}
