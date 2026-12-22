// Loads the candidate side of Job Fit and saves the score. Shared by
// job-from-screenshot and job-rescore. The pure parts live in the shared contracts.
import { type JobFitJob, computeJobFit } from '../_shared/contracts/job-fit.ts';
import { buildCandidate, coerceResume } from '../_shared/contracts/candidate.ts';
import type { CandidateFitInput, JobFitResult } from '../_shared/contracts/job.ts';
import { HttpError } from '../_shared/http.ts';
import type { CandidateStore, JobStore } from './store.ts';

export { buildCandidate, coerceResume, EXPERIENCE_LEVEL_YEARS, type CandidateSources } from '../_shared/contracts/candidate.ts';

/**
 * Loads everything Job Fit needs for a user. A résumé id that isn't theirs
 * (or doesn't exist) is a 404, checked before any quota or AI spend.
 */
export async function loadCandidate(
  store: CandidateStore,
  userId: string,
  resumeId: string | undefined,
  now: Date,
  /** Score this job against its tailored copy when the caller names no résumé. */
  preferJobId?: string,
): Promise<CandidateFitInput | null> {
  const [resumeRow, skillNames, onboarding] = await Promise.all([
    store.findResume(userId, resumeId, preferJobId),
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
