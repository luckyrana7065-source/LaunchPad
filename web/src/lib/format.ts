/** How the site writes job facts: Indian rupees in lakhs, experience in years, dates as "3 days ago". */

export type SalaryFields = {
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
};

const LAKH = 100_000;
const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function lakhs(n: number): string {
  const v = n / LAKH;
  return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toString();
}

/** "₹6–9 LPA", "₹25,000–35,000 a month", "Up to $120,000 a year", or null when unknown. */
export function formatSalary(job: SalaryFields): string | null {
  const { salary_min: min, salary_max: max } = job;
  if (min == null && max == null) return null;
  const currency = (job.salary_currency ?? 'INR').toUpperCase();
  const period = job.salary_period ?? 'unknown';
  if (currency === 'INR' && (period === 'year' || period === 'unknown') && Math.max(min ?? 0, max ?? 0) >= LAKH) {
    if (min != null && max != null && min !== max) return `₹${lakhs(min)}–${lakhs(max)} LPA`;
    if (min != null && max == null) return `₹${lakhs(min)}+ LPA`;
    if (min == null && max != null) return `Up to ₹${lakhs(max)} LPA`;
    return `₹${lakhs(min ?? max ?? 0)} LPA`;
  }
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
  const per = period === 'month' ? ' a month' : period === 'hour' ? ' an hour' : period === 'year' ? ' a year' : '';
  const n = (v: number) => `${symbol}${inr.format(v)}`;
  if (min != null && max != null && min !== max) return `${n(min)}–${inr.format(max)}${per}`;
  if (min != null && max == null) return `${n(min)}+${per}`;
  if (min == null && max != null) return `Up to ${n(max)}${per}`;
  return `${n(min ?? max ?? 0)}${per}`;
}

/** "Fresher", "0–2 years", "5+ years", or null. */
export function formatExperience(min: number | null, max: number | null): string | null {
  const y = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  const years = (v: number) => `${y(v)} year${v === 1 ? '' : 's'}`;
  if (min == null && max == null) return null;
  if (min === 0 && max === 0) return 'Fresher';
  if (min === 0 && max == null) return 'Freshers welcome';
  if (min != null && max != null) return min === max ? years(min) : `${y(min)}–${years(max)}`;
  if (min != null) return `${y(min)}+ years`;
  return `Up to ${years(max ?? 0)}`;
}

const MODES: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };
export const workModeLabel = (mode: string | null): string | null => (mode ? (MODES[mode] ?? null) : null);

const TYPES: Record<string, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
  temporary: 'Temporary',
};
export const employmentLabel = (type: string | null): string | null => (type ? (TYPES[type] ?? null) : null);

/** "Today", "Yesterday", "3 days ago", "2 weeks ago", "12 Mar". */
export function formatPosted(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const days = Math.floor((startOfDay(now) - startOfDay(then)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 28) return `${Math.floor(days / 7)} week${days < 14 ? '' : 's'} ago`;
  return then.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** "Apply by 31 Jan" (or "Closes today"), or null without a deadline. */
export function formatDeadline(date: string | null, now: Date = new Date()): string | null {
  if (!date) return null;
  const d = new Date(`${date}T23:59:59`);
  const days = Math.floor((startOfDay(d) - startOfDay(now)) / 86_400_000);
  if (days < 0) return 'Closed';
  if (days === 0) return 'Closes today';
  return `Apply by ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * A title cut after each "/" or "_" that runs straight on into a word, so a long run such as
 * "Troubleshooting/Automation" or "IN_RBIN_Plant_Logistics" can wrap there (the page puts a <wbr>
 * between the parts) before it has to break inside a word. Joined back, the parts are the title.
 */
export function wrapPoints(text: string): string[] {
  return text.split(/(?<=[/_])(?=[^\s/_])/);
}
