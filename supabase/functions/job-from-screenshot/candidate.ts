// Builds the candidate side of Job Fit from the user's résumé, skills and
// onboarding answers, and saves the score. Shared by job-from-screenshot and
// job-rescore.
import { type JobFitJob, computeJobFit } from '../_shared/contracts/job-fit.ts';
import type { CandidateFitInput, JobFitResult } from '../_shared/contracts/job.ts';
import { EMPTY_RESUME, type ResumeContent, ResumeContentSchema } from '../_shared/contracts/resume.ts';
import { resumeSkills, resumeToPlainText, yearsOfExperience } from '../_shared/contracts/resume-text.ts';
import { HttpError } from '../_shared/http.ts';
import type { CandidateStore, JobStore, OnboardingFitRow } from './store.ts';

/** onboarding_profiles.experience_level (enum public.experience_level) → years. */
export const EXPERIENCE_LEVEL_YEARS: Record<string, number> = {
  none: 0,
  internship: 0.25,
  lt_1: 0.5,
  y1_3: 2,
  y3_plus: 4,
};

/**
 * Stored résumé JSON is trusted only as far as it parses. A section that
 * doesn't match the schema falls back to empty, so one bad field can't hide
 * the rest of the résumé from the fit score.
 */
export function coerceResume(content: unknown): ResumeContent {
  const whole = ResumeContentSchema.safeParse(content);
  if (whole.success) return whole.data;
  if (!content || typeof content !== 'object' || Array.isArray(content)) return EMPTY_RESUME;
  const raw = content as Record<string, unknown>;
  const out: Record<string, unknown> = { ...EMPTY_RESUME };
  for (const [key, schema] of Object.entries(ResumeContentSchema.shape)) {
    const part = schema.safeParse(raw[key]);
    if (part.success) out[key] = part.data;
  }
  return out as ResumeContent;
}

function dedupeCaseInsensitive(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const s = typeof n === 'string' ? n.trim() : '';
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out;
}

export type CandidateSources = {
  resume: ResumeContent | null;
  skillNames: string[];
  onboarding: OnboardingFitRow | null;
};

/**
 * Pure: the CandidateFitInput, or null when there is nothing to score against
 * (no résumé and no skills). Years come from résumé dates when they give any,
 * otherwise from the onboarding experience level.
 */
export function buildCandidate(src: CandidateSources, now: Date): CandidateFitInput | null {
  const skills = dedupeCaseInsensitive([...(src.resume ? resumeSkills(src.resume) : []), ...src.skillNames]);
  if (!src.resume && skills.length === 0) return null;

  const resumeYears = src.resume ? yearsOfExperience(src.resume, now) : 0;
  const levelYears = EXPERIENCE_LEVEL_YEARS[src.onboarding?.experience_level ?? ''] ?? 0;
  const yearsExperience = Number.isFinite(resumeYears) && resumeYears > 0 ? resumeYears : levelYears;

  const ob = src.onboarding;
  const education = ob?.education_level;
  return {
    skills,
    resumeText: src.resume ? resumeToPlainText(src.resume) : '',
    yearsExperience,
    educationLevel: typeof education === 'number' && education >= 1 && education <= 5 ? education : null,
    city: ob?.preferred_city?.trim() || null,
    openToRelocate: ob?.open_to_relocate ?? null,
    remotePreferred: ob?.remote_preferred ?? null,
  };
}

/**
 * Loads everything Job Fit needs for a user. A résumé id that isn't theirs
 * (or doesn't exist) is a 404, checked before any quota or AI spend.
 */
export async function loadCandidate(store: CandidateStore, userId: string, resumeId: string | undefined, now: Date): Promise<CandidateFitInput | null> {
  const [resumeRow, skillNames, onboarding] = await Promise.all([
    store.findResume(userId, resumeId),
    store.listSkillNames(userId),
    store.findOnboarding(userId),
  ]);
  if (resumeId && !resumeRow) throw new HttpError(404, 'bad_request');
  return buildCandidate({ resume: resumeRow ? coerceResume(resumeRow.content) : null, skillNames, onboarding }, now);
}

/** Scores the job for the candidate and saves it on the user's link (null clears the score). */
export async function scoreAndLink(
  store: JobStore,
  userId: string,
  job: JobFitJob & { id: string },
  candidate: CandidateFitInput | null,
): Promise<JobFitResult | null> {
  const fit = candidate ? computeJobFit(job, candidate) : null;
  await store.upsertUserJob(userId, job.id, fit);
  return fit;
}

/** The 0..100 integer stored in user_jobs.fit_score. */
export function fitScoreColumn(fit: JobFitResult | null): number | null {
  if (!fit || !Number.isFinite(fit.score)) return null;
  return Math.max(0, Math.min(100, Math.round(fit.score)));
}
