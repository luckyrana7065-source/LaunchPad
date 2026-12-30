// Suggested jobs: the open jobs that suit the person's profile, best first, each with why.
//
// Worked out on the phone from what the person told us (career goal, roles they like, skills,
// experience, city), with no AI and no request per job. It is not Job Fit: no score is shown,
// it reads only the job's title, skills, experience range and place, and checking Job Fit stays
// the person's choice (one of the month's checks, docs/DECISIONS.md 2026-12-25).
import type { JobSummary } from '@contracts/job';
import { titleSimilarity } from '@contracts/fit-evidence.ts';
import { samePlace } from '@contracts/job-fit.ts';
import { jobPart } from '@contracts/job-text.ts';
import { canonicalSkillKey, createSkillMatcher, findCatalogSkills, skillKind, uniqueSkills } from '@contracts/skill-match.ts';
import { z } from 'zod';
import type { TrackerStatus } from './types';

export const SuggestionRoleSchema = z.object({
  title: z.string(),
  /** Where it comes from: a role they said they like in the quiz, or their own résumé. */
  from: z.enum(['interest', 'resume']),
});

export const SuggestionProfileSchema = z.object({
  /** The career goal's title ("Data Analyst"), or null without one. */
  goal: z.string().nullable(),
  /** Other roles that count: ones liked in the quiz, the résumé's headline and latest jobs. */
  roles: z.array(SuggestionRoleSchema),
  /** Skill names: the person's skills and their résumé's. */
  skills: z.array(z.string()),
  /** Years of experience, or null when they never said and the résumé doesn't show. */
  years: z.number().nullable(),
  city: z.string().nullable(),
  relocate: z.boolean().nullable(),
  remote: z.boolean().nullable(),
});
export type SuggestionProfile = z.infer<typeof SuggestionProfileSchema>;

/** One line of "why this job": the most telling first. */
export type SuggestionReason =
  | { kind: 'goal' }
  | { kind: 'role'; role: string }
  /** The first shared skills by name, and how many are shared in all. */
  | { kind: 'skills'; matched: string[]; count: number }
  | { kind: 'experience'; years: number }
  | { kind: 'remote' }
  | { kind: 'city'; city: string };

export type Suggestion = { job: JobSummary; reasons: SuggestionReason[] };

/** How many suggestions For you shows at first, and each "Show more" adds. */
export const SUGGESTIONS_LIMIT = 20;

/** A title this close to the goal or a liked role counts as the same kind of job (role words, 0..1). */
export const ROLE_MATCH_AT = 0.5;
/** Below this the title says nothing: only the skills can make the job a suggestion. */
const ROLE_SOME_AT = 0.3;
/** A role liked in the quiz or on the résumé counts a little less than the chosen goal. */
const OTHER_ROLE_WEIGHT = 0.85;
/** With skills to compare, the title and the skills share the ranking. */
const ROLE_SHARE = 0.55;
/** Skills a job lists as preferred count half. */
const PREFERRED_WEIGHT = 0.5;
/** Without a matching title, the skills alone make a suggestion only with at least this many in common... */
export const SKILLS_ALONE_MIN = 2;
/** ...and at least this share of the job's skills. */
const SKILLS_ALONE_SHARE = 0.3;
/** Skills read from a post that lists none: the most it names. */
const SKILLS_FROM_TEXT = 12;
/** A suggestion needs at least this much in common before experience and place are weighed... */
const MIN_RELEVANCE = 0.2;
/**
 * ...and this much after: a job far beyond the person's experience in a city they won't move to
 * (8 years asked of a fresher, in Bengaluru, for someone staying in Pune) is not a suggestion.
 */
export const MIN_RANK = 0.1;
/** The "why" line names at most this many of the shared skills ("and 2 more" for the rest). */
export const REASON_SKILLS = 2;

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Whether there is anything to suggest from: a goal, a liked role or a skill. */
export function hasSuggestionProfile(p: SuggestionProfile | null | undefined): boolean {
  return !!p && (!!p.goal?.trim() || p.roles.some((r) => r.title.trim()) || p.skills.some((s) => s.trim()));
}

/** The job's skills: listed ones (required, then preferred), else the ones its title and description name. Soft skills don't count. */
function jobSkills(job: JobSummary): { required: string[]; preferred: string[] } {
  const hard = (s: string) => skillKind(s) !== 'S';
  const required = uniqueSkills(job.required_skills ?? []).filter(hard);
  const keys = new Set(required.map(canonicalSkillKey));
  const preferred = uniqueSkills(job.preferred_skills ?? [])
    .filter(hard)
    .filter((s) => !keys.has(canonicalSkillKey(s)));
  if (required.length > 0 || preferred.length > 0) return { required, preferred };
  const text = [job.title, jobPart(job.description_text)].filter(Boolean).join('\n');
  const named = findCatalogSkills(text)
    .filter((h) => h.kind !== 'S')
    .sort((x, y) => y.count - x.count || x.first - y.first)
    .map((h) => h.name);
  return { required: uniqueSkills(named).slice(0, SKILLS_FROM_TEXT), preferred: [] };
}

/** 0..1, and the reason to give, for how close the job's title is to the goal or a liked role. */
function roleMatch(title: string, p: SuggestionProfile): { score: number; reason: SuggestionReason | null } {
  const goal = p.goal?.trim() ? titleSimilarity(title, p.goal) : 0;
  let best = { score: goal, reason: goal >= ROLE_MATCH_AT ? ({ kind: 'goal' } as SuggestionReason) : null };
  for (const role of p.roles) {
    if (!role.title.trim()) continue;
    const s = titleSimilarity(title, role.title) * OTHER_ROLE_WEIGHT;
    if (s > best.score) best = { score: s, reason: s >= ROLE_MATCH_AT * OTHER_ROLE_WEIGHT ? { kind: 'role', role: role.title.trim() } : null };
  }
  return best;
}

/**
 * Experience against the job's range: 1 when it fits, less the further below the minimum it is,
 * a little less when far above the maximum. Null years or no range: no effect.
 */
function experienceFactor(job: JobSummary, years: number | null): { factor: number; fits: boolean } {
  const { experience_min: min, experience_max: max } = job;
  if (years === null || (min === null && max === null)) return { factor: 1, fits: false };
  if (min !== null && years + 0.5 < min) return { factor: Math.max(0.25, ((years + 1) / (min + 1)) ** 1.5), fits: false };
  if (max !== null && years > max + 4) return { factor: 0.7, fits: false };
  return { factor: 1, fits: true };
}

/** Where the job is against where the person wants to work. */
function placeFactor(job: JobSummary, p: SuggestionProfile): { factor: number; reason: SuggestionReason | null } {
  if (job.work_mode === 'remote') return { factor: 1, reason: { kind: 'remote' } };
  const remoteWish = p.remote === true ? 0.85 : 1;
  const same = samePlace(job.location, p.city);
  if (same === true) return { factor: remoteWish, reason: { kind: 'city', city: p.city!.trim() } };
  if (same === null) return { factor: 0.9 * remoteWish, reason: null };
  // Another city.
  const move = p.relocate === true ? 0.85 : p.relocate === false ? 0.45 : 0.7;
  return { factor: move * remoteWish, reason: null };
}

type Ranked = Suggestion & { rank: number; at: number };

/** One job's rank (0..1) and reasons, or null when it doesn't suit the profile. */
export function rankJob(job: JobSummary, p: SuggestionProfile, has: (skill: string) => boolean): Ranked | null {
  const role = roleMatch(job.title ?? '', p);
  const { required, preferred } = jobSkills(job);
  const matchedRequired = required.filter(has);
  const matchedPreferred = preferred.filter(has);
  const matched = [...matchedRequired, ...matchedPreferred];
  const total = required.length + PREFERRED_WEIGHT * preferred.length;
  const skillShare = total > 0 ? (matchedRequired.length + PREFERRED_WEIGHT * matchedPreferred.length) / total : null;
  const withSkills = skillShare !== null && p.skills.length > 0;

  const titleCounts = role.score >= ROLE_SOME_AT;
  const skillsCount = withSkills && matched.length >= Math.min(SKILLS_ALONE_MIN, total) && skillShare! >= SKILLS_ALONE_SHARE;
  if (!titleCounts && !skillsCount) return null;

  const relevance = withSkills ? ROLE_SHARE * role.score + (1 - ROLE_SHARE) * skillShare! : role.score;
  if (relevance < MIN_RELEVANCE) return null;
  const exp = experienceFactor(job, p.years);
  const place = placeFactor(job, p);

  const reasons: SuggestionReason[] = [];
  if (role.reason) reasons.push(role.reason);
  if (matched.length > 0) reasons.push({ kind: 'skills', matched: matched.slice(0, REASON_SKILLS), count: matched.length });
  if (exp.fits && p.years !== null) reasons.push({ kind: 'experience', years: Math.floor(p.years) });
  if (place.reason) reasons.push(place.reason);
  const rank = clamp01(relevance * exp.factor * place.factor);
  if (rank < MIN_RANK) return null;
  const at = Date.parse(job.created_at);
  return { job, reasons, rank, at: Number.isFinite(at) ? at : 0 };
}

/**
 * The open jobs that suit the profile, best first (newest first between equals), at most `limit`.
 * Jobs the person has already applied to (or gone further with) are left out: they are in My jobs.
 * Saved ones stay, so a job checked from here doesn't vanish.
 */
export function suggestJobs(
  jobs: readonly JobSummary[],
  profile: SuggestionProfile | null | undefined,
  opts: { listed?: (jobId: string) => TrackerStatus | null; limit?: number } = {},
): Suggestion[] {
  if (!profile || !hasSuggestionProfile(profile)) return [];
  const matcher = createSkillMatcher(profile.skills, '');
  const listed = opts.listed ?? (() => null);
  const ranked: Ranked[] = [];
  for (const job of jobs) {
    const status = listed(job.id);
    if (status !== null && status !== 'saved') continue;
    const r = rankJob(job, profile, matcher.has);
    if (r) ranked.push(r);
  }
  ranked.sort((a, b) => b.rank - a.rank || b.at - a.at);
  return ranked.slice(0, opts.limit ?? SUGGESTIONS_LIMIT).map(({ job, reasons }) => ({ job, reasons }));
}
