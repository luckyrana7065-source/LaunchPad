import {
  EMPLOYMENT_TYPES,
  JOB_FIT_BANDS,
  JOB_FIT_FORMULA_VERSIONS,
  type JobFitBand,
  type JobFitComponent,
  type JobFitResult,
  type JobFitSkill,
  type JobSummary,
  JOB_FIT_WEIGHTS,
  SALARY_PERIODS,
  WORK_MODES,
} from '@contracts/job';
import { i18n } from '@/i18n';
import { type JobListItem, TRACKER_STATUSES, type TrackerStatus, type UserJobDetail } from './types';

// Rows come from the database (jsonb, joins, numeric strings). Nothing here
// trusts their shape: anything missing or odd becomes a safe default.

type Row = Record<string, unknown>;

const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
};
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim() !== '') : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Valid ISO times only, de-duplicated, oldest first. */
export function toIsoDates(v: unknown): string[] {
  const times = strings(v)
    .map((s) => Date.parse(s))
    .filter((n) => Number.isFinite(n));
  return [...new Set(times)].sort((a, b) => a - b).map((n) => new Date(n).toISOString());
}

function appliedResume(row: Row) {
  const title = str(row.applied_resume_title);
  return title ? { id: str(row.applied_resume_id), title } : null;
}

/** A Supabase to-one join can come back as an object or a one-element array. */
export function joined(v: unknown): Row | null {
  const one = Array.isArray(v) ? v[0] : v;
  return isRow(one) ? one : null;
}

export function toTrackerStatus(v: unknown): TrackerStatus {
  return oneOf(v, TRACKER_STATUSES, 'saved');
}

export function toFitScore(v: unknown): number | null {
  const n = num(v);
  return n == null ? null : Math.round(Math.max(0, Math.min(100, n)));
}

/** "Your jobs" row from user_jobs + jobs(...). null if the job itself is missing. */
export function mapUserJobRow(row: unknown): JobListItem | null {
  if (!isRow(row)) return null;
  const job = joined(row.jobs);
  const jobId = str(job?.id) ?? str(row.job_id);
  if (!job || !jobId) return null;
  return {
    jobId,
    title: str(job.title)?.trim() ?? i18n.t('jobs:format.untitled'),
    company: str(job.company_name)?.trim() ?? null,
    location: str(job.location)?.trim() ?? null,
    fitScore: toFitScore(row.fit_score),
    fitUnlocked: row.fit_unlocked_at != null,
    fitVersion: Number(row.fit_version) || 1,
    trackerStatus: toTrackerStatus(row.tracker_status),
    addedAt: str(row.created_at) ?? str(job.created_at) ?? '',
    appliedAt: str(row.applied_at),
    nextFollowupAt: str(row.next_followup_at),
    interviewDates: toIsoDates(row.interview_dates),
    deadline: str(job.deadline),
    hasAppliedResume: !!str(row.applied_resume_id) || !!str(row.applied_resume_title),
  };
}

/** Newest first, rows without a job dropped. */
export function mapUserJobRows(rows: unknown): JobListItem[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map(mapUserJobRow)
    .filter((r): r is JobListItem => r !== null)
    .sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0));
}

export function toJobSummary(v: unknown): JobSummary | null {
  const job = joined(v);
  const id = str(job?.id);
  if (!job || !id) return null;
  return {
    id,
    title: str(job.title)?.trim() ?? i18n.t('jobs:format.untitled'),
    company_name: str(job.company_name),
    ...(job.found_by_naukriswitch === true ? { found_by_naukriswitch: true } : {}),
    location: str(job.location),
    work_mode: oneOf(job.work_mode, WORK_MODES, 'unknown'),
    employment_type: job.employment_type == null ? null : oneOf(job.employment_type, EMPLOYMENT_TYPES, 'unknown'),
    required_skills: strings(job.required_skills),
    preferred_skills: strings(job.preferred_skills),
    experience_min: num(job.experience_min),
    experience_max: num(job.experience_max),
    education: str(job.education),
    salary_min: num(job.salary_min),
    salary_max: num(job.salary_max),
    salary_currency: str(job.salary_currency)?.trim() ?? null,
    salary_period: job.salary_period == null ? null : oneOf(job.salary_period, SALARY_PERIODS, 'unknown'),
    description_text: str(job.description_text),
    apply_url: str(job.apply_url)?.startsWith('https://') ? str(job.apply_url) : null,
    deadline: str(job.deadline),
    created_at: str(job.created_at) ?? '',
  };
}

const KNOCKOUT_IDS = [
  'experience_gap',
  'education_below_minimum',
  'location_mismatch',
  'missing_core_skills',
  'requirements_unclear',
  'missing_credential',
  'overqualified',
  'leadership_gap',
  'field_mismatch',
] as const;
const EVIDENCE = ['work', 'verified', 'project', 'certification', 'practised', 'listed', 'related', 'missing'] as const;

/** fit_breakdown.skills → JobFitSkill[], dropping anything malformed. */
function parseFitSkills(v: unknown): JobFitSkill[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.flatMap((x) => {
    if (!isRow(x)) return [];
    const name = str(x.name);
    const evidence = EVIDENCE.find((e) => e === x.evidence);
    if (!name || !evidence) return [];
    const skill: JobFitSkill = { name, required: x.required === true, evidence, credit: clamp01(num(x.credit) ?? 0) };
    const via = str(x.via);
    if (via) skill.via = via;
    const months = num(x.months);
    if (months != null) skill.months = months;
    const ago = num(x.lastUsedMonthsAgo);
    if (ago != null) skill.lastUsedMonthsAgo = ago;
    return [skill];
  });
}

/** fit_breakdown.weights, only when every component has one. */
function parseWeights(v: unknown): Record<JobFitComponent, number> | undefined {
  if (!isRow(v)) return undefined;
  const keys = Object.keys(JOB_FIT_WEIGHTS) as JobFitComponent[];
  const out = Object.fromEntries(keys.map((k) => [k, num(v[k])]));
  return keys.every((k) => out[k] != null) ? (out as Record<JobFitComponent, number>) : undefined;
}

/** user_jobs.fit_breakdown (jsonb) → JobFitResult, or null if it isn't one. */
export function parseFit(v: unknown): JobFitResult | null {
  if (!isRow(v)) return null;
  const score = toFitScore(v.score);
  if (score == null) return null;
  const comps = isRow(v.components) ? v.components : {};
  const components = Object.fromEntries(
    (Object.keys(JOB_FIT_WEIGHTS) as JobFitComponent[]).map((k) => [k, clamp01(num(comps[k]) ?? 0)]),
  ) as Record<JobFitComponent, number>;
  const knockouts = (Array.isArray(v.knockouts) ? v.knockouts : []).flatMap((k) => {
    if (!isRow(k) || !KNOCKOUT_IDS.includes(k.id as (typeof KNOCKOUT_IDS)[number])) return [];
    const message = str(k.message);
    if (!message) return [];
    return [{ id: k.id as (typeof KNOCKOUT_IDS)[number], penalty: num(k.penalty) ?? 0, message }];
  });
  const weights = parseWeights(v.weights);
  const skills = parseFitSkills(v.skills);
  const band = JOB_FIT_BANDS.find((b): b is JobFitBand => b === v.band);
  const relevantYears = num(v.relevantYears);
  return {
    score,
    components,
    ...(weights ? { weights } : {}),
    ...(band ? { band } : {}),
    matchedSkills: strings(v.matchedSkills),
    missingRequiredSkills: strings(v.missingRequiredSkills),
    missingPreferredSkills: strings(v.missingPreferredSkills),
    ...(skills ? { skills } : {}),
    ...(relevantYears != null ? { relevantYears } : {}),
    knockouts,
    // Scores saved before formula 2 carry no version.
    formulaVersion: JOB_FIT_FORMULA_VERSIONS.find((n) => n === v.formulaVersion) ?? 1,
  };
}

/** user_jobs row with jobs(...) joined → the detail screen's data. */
export function mapUserJobDetail(row: unknown): UserJobDetail | null {
  if (!isRow(row)) return null;
  const job = toJobSummary(row.jobs);
  if (!job) return null;
  return {
    job,
    fit: parseFit(row.fit_breakdown),
    fitUnlocked: row.fit_unlocked_at != null,
    trackerStatus: toTrackerStatus(row.tracker_status),
    appliedAt: str(row.applied_at),
    nextFollowupAt: str(row.next_followup_at),
    interviewDates: toIsoDates(row.interview_dates),
    notes: typeof row.notes === 'string' ? row.notes : '',
    appliedResume: appliedResume(row),
  };
}
