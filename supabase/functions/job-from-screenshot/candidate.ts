// Loads the candidate side of Job Fit and saves the score. Shared by
// job-from-screenshot and job-rescore. The pure parts live in the shared contracts.
import { type JobFitJob, computeJobFit } from '../_shared/contracts/job-fit.ts';
import { buildCandidate, coerceResume } from '../_shared/contracts/candidate.ts';
import type { CandidateFitInput, JobFitResult } from '../_shared/contracts/job.ts';
import { HttpError } from '../_shared/http.ts';
import type { CandidateStore, JobStore, ResumeFitRow } from './store.ts';

export { buildCandidate, coerceResume, EXPERIENCE_LEVEL_YEARS, type CandidateSources } from '../_shared/contracts/candidate.ts';

/**
 * Loads everything Job Fit needs for a user. A résumé id that isn't theirs
 * (or doesn't exist) is a 404, checked before any quota or AI spend.
 */
export async function loadCandidate(store: CandidateStore, userId: string, resumeId: string | undefined, now: Date): Promise<CandidateFitInput | null> {
  const [resume, skillNames, onboarding] = await Promise.all([
    store.findResume(userId, resumeId),
    store.listSkillNames(userId),
    store.findOnboarding(userId),
  ]);
  if (resumeId && !resume) throw new HttpError(404, 'bad_request');
  return buildCandidate({ resume: resume ? coerceResume(resume.content) : null, skillNames, onboarding }, now);
}

/** What each of these jobs is scored against: its tailored copy when it has one (the latest), else the main résumé. */
export async function loadCandidates(store: CandidateStore, userId: string, jobIds: string[], now: Date): Promise<(jobId: string) => CandidateFitInput | null> {
  const [main, copies, skillNames, onboarding] = await Promise.all([
    store.findResume(userId),
    store.listTailoredResumes(userId, jobIds),
    store.listSkillNames(userId),
    store.findOnboarding(userId),
  ]);
  const candidate = (resume: ResumeFitRow | null) => buildCandidate({ resume: resume ? coerceResume(resume.content) : null, skillNames, onboarding }, now);
  const usual = candidate(main);
  const byJob = new Map(copies.map((copy) => [copy.jobId, candidate(copy)]));
  return (jobId) => byJob.get(jobId) ?? usual;
}

/** Scores jobs for the candidate and saves it on the user's links (null clears the score). */
export async function scoreAndLink<J extends JobFitJob & { id: string }>(
  store: JobStore,
  userId: string,
  jobs: J[],
  candidateFor: (jobId: string) => CandidateFitInput | null,
  opts?: { unlock?: boolean },
): Promise<{ jobId: string; fit: JobFitResult | null }[]> {
  const fits = jobs.map((job) => {
    const candidate = candidateFor(job.id);
    return { jobId: job.id, fit: candidate ? computeJobFit(job, candidate) : null };
  });
  if (fits.length) await store.saveFits(userId, fits, opts);
  return fits;
}

/** The 0..100 integer stored in user_jobs.fit_score. */
export function fitScoreColumn(fit: JobFitResult | null): number | null {
  if (!fit || !Number.isFinite(fit.score)) return null;
  return Math.max(0, Math.min(100, Math.round(fit.score)));
}
