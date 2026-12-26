import { buildCandidate, type OnboardingFitRow } from '@contracts/candidate.ts';
import type { SkillProgress } from '@contracts/fit-evidence.ts';
import { computeJobFit, type JobFitJob } from '@contracts/job-fit.ts';
import type { ResumeContent } from '@contracts/resume.ts';
import { atsReportFor } from '../ats-score';

/** Everything besides the résumé that Job Fit needs: loaded once, reused for every toggle. */
export type FitContext = {
  job: JobFitJob;
  skillNames: string[];
  onboarding: OnboardingFitRow | null;
  /** Skills verified and practised in sprints, which Job Fit counts (formula 6). */
  progress?: SkillProgress;
  now: Date;
};

/**
 * Job Fit for this résumé, computed exactly as the server does (same shared code), so the
 * "75% → 84%" shown while tailoring is the score the job will show after saving.
 */
export function fitFor(resume: ResumeContent, ctx: FitContext): number | null {
  const candidate = buildCandidate({ resume, skillNames: ctx.skillNames, onboarding: ctx.onboarding, progress: ctx.progress }, ctx.now);
  return candidate ? computeJobFit(ctx.job, candidate).score : null;
}

export type TailorScores = { fit: number | null; ats: number };

export function scoresFor(resume: ResumeContent, ctx: FitContext, atsKeywords: string[]): TailorScores {
  return { fit: fitFor(resume, ctx), ats: atsReportFor(resume, atsKeywords).score };
}
