// Turns what the vision model extracted into a row that always satisfies the
// public.jobs checks. Parsing formats like "5-8 LPA" is the model's job (see
// prompts.ts); this file only enforces shape, limits and sanity.
import { EMPLOYMENT_TYPES, type ExtractedJob, type JobSummary, SALARY_PERIODS, WORK_MODES } from '../_shared/contracts/job.ts';

/** Column limits from the jobs table checks (migration 20261218000001). */
export const JOB_LIMITS = {
  title: 160,
  companyName: 160,
  location: 160,
  education: 200,
  description: 20000,
  skill: 60,
  skillsPerList: 40,
  applyUrl: 500,
  /** numeric(4,1) */
  experienceMax: 99,
  /** numeric(12,2) */
  salaryMax: 9_999_999_999,
} as const;

/** Deadlines further in the past than this are dropped as misreads or stale posts. */
export const DEADLINE_PAST_GRACE_DAYS = 30;
/** And anything more than two years out is almost certainly a misread. */
export const DEADLINE_FUTURE_MAX_DAYS = 730;

export const UNTITLED_ROLE = 'Untitled role';

/** The fields of a jobs row that come from the posting (no id, source or ownership). */
export type NormalizedJob = Omit<JobSummary, 'id' | 'created_at'>;

// Postgres text can't hold NUL, and other control characters are never meaningful here.
// deno-lint-ignore no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters, collapses runs of spaces, trims, and caps to `max` characters. */
export function cleanLine(value: string | null | undefined, max: number): string | null {
  if (typeof value !== 'string') return null;
  const s = value.replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return capChars(s, max).trim() || null;
}

/** Like cleanLine but keeps paragraph breaks (max two newlines in a row). */
export function cleanMultiline(value: string | null | undefined, max: number): string | null {
  if (typeof value !== 'string') return null;
  const s = value
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL, '')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v\u00A0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!s) return null;
  return capChars(s, max).trim() || null;
}

/** Caps by code points so a surrogate pair (emoji, ₹ is fine) is never split. */
function capChars(s: string, max: number): string {
  if (s.length <= max) return s;
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max).join('');
}

/** Trims, caps, drops empties and de-duplicates case-insensitively (first spelling wins). */
export function cleanSkills(list: readonly string[] | null | undefined, exclude: readonly string[] = []): string[] {
  const seen = new Set(exclude.map((s) => s.toLowerCase()));
  const out: string[] = [];
  for (const raw of list ?? []) {
    const skill = cleanLine(raw, JOB_LIMITS.skill);
    if (!skill) continue;
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(skill);
    if (out.length >= JOB_LIMITS.skillsPerList) break;
  }
  return out;
}

function cleanNumber(n: number | null | undefined, max: number, decimals: number): number | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
  const f = 10 ** decimals;
  return Math.min(max, Math.round(n * f) / f);
}

/** Cleans a min/max pair and swaps it when the model read it backwards. */
export function cleanRange(
  min: number | null | undefined,
  max: number | null | undefined,
  cap: number,
  decimals: number,
): [number | null, number | null] {
  const lo = cleanNumber(min, cap, decimals);
  const hi = cleanNumber(max, cap, decimals);
  if (lo != null && hi != null && lo > hi) return [hi, lo];
  return [lo, hi];
}

/** Only absolute https URLs survive (the DB also checks ^https://). */
export function cleanApplyUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!s || s.length > JOB_LIMITS.applyUrl || /\s/.test(s)) return null;
  try {
    const url = new URL(s);
    if (url.protocol !== 'https:' || !url.hostname.includes('.')) return null;
    if (url.username || url.password) return null;
    return s;
  } catch {
    return null;
  }
}

/** A real calendar date as YYYY-MM-DD, not long past and not absurdly far ahead. */
export function cleanDeadline(value: string | null | undefined, now: Date): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = (date.getTime() - today) / 86_400_000;
  if (days < -DEADLINE_PAST_GRACE_DAYS || days > DEADLINE_FUTURE_MAX_DAYS) return null;
  return s;
}

export function cleanCurrency(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim().toUpperCase();
  if (s === '₹' || s === 'RS' || s === 'RS.') return 'INR';
  return /^[A-Z]{3}$/.test(s) ? s : null;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function normalizeJob(x: ExtractedJob, now: Date): NormalizedJob {
  const required = cleanSkills(x.requiredSkills);
  // A skill listed as both required and preferred counts once, as required.
  const preferred = cleanSkills(x.preferredSkills, required);
  const [experienceMin, experienceMax] = cleanRange(x.experienceMin, x.experienceMax, JOB_LIMITS.experienceMax, 1);
  const [salaryMin, salaryMax] = cleanRange(x.salaryMin, x.salaryMax, JOB_LIMITS.salaryMax, 2);
  const hasSalary = salaryMin != null || salaryMax != null;

  return {
    title: cleanLine(x.title, JOB_LIMITS.title) ?? UNTITLED_ROLE,
    company_name: cleanLine(x.companyName, JOB_LIMITS.companyName),
    location: cleanLine(x.location, JOB_LIMITS.location),
    work_mode: oneOf(x.workMode, WORK_MODES, 'unknown'),
    employment_type: oneOf(x.employmentType, EMPLOYMENT_TYPES, 'unknown'),
    required_skills: required,
    preferred_skills: preferred,
    experience_min: experienceMin,
    experience_max: experienceMax,
    education: cleanLine(x.education, JOB_LIMITS.education),
    salary_min: salaryMin,
    salary_max: salaryMax,
    salary_currency: hasSalary ? cleanCurrency(x.salaryCurrency) : null,
    salary_period: hasSalary ? oneOf(x.salaryPeriod, SALARY_PERIODS, 'unknown') : null,
    description_text: cleanMultiline(x.descriptionText, JOB_LIMITS.description),
    apply_url: cleanApplyUrl(x.applyUrl),
    deadline: cleanDeadline(x.deadline, now),
  };
}

/**
 * A posting added again, keeping what the first time showed and this time doesn't: the second
 * screenshot is often only part of the page. What is stated now wins.
 */
export function withEarlierDetails(now: NormalizedJob, before: NormalizedJob): NormalizedJob {
  const hasSalary = now.salary_min != null || now.salary_max != null;
  const hasExperience = now.experience_min != null || now.experience_max != null;
  const hasSkills = now.required_skills.length > 0 || now.preferred_skills.length > 0;
  const longer = (now.description_text?.length ?? 0) >= (before.description_text?.length ?? 0) ? now : before;
  // Groups that only make sense together (a range, a salary with its currency) are taken whole.
  const salary = hasSalary ? now : before;
  const experience = hasExperience ? now : before;
  const skills = hasSkills ? now : before;
  return {
    title: now.title,
    company_name: now.company_name ?? before.company_name,
    location: now.location ?? before.location,
    work_mode: now.work_mode !== 'unknown' ? now.work_mode : before.work_mode,
    employment_type: now.employment_type && now.employment_type !== 'unknown' ? now.employment_type : before.employment_type,
    required_skills: skills.required_skills,
    preferred_skills: skills.preferred_skills,
    experience_min: experience.experience_min,
    experience_max: experience.experience_max,
    education: now.education ?? before.education,
    salary_min: salary.salary_min,
    salary_max: salary.salary_max,
    salary_currency: salary.salary_currency,
    salary_period: salary.salary_period,
    description_text: longer.description_text,
    apply_url: now.apply_url ?? before.apply_url,
    deadline: now.deadline ?? before.deadline,
  };
}
