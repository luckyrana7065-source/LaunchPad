import { ROUND_PLAN, type InterviewLength, type QuestionCategory } from '@contracts/interview';
import { CLOSED_STAGES } from '@/features/jobs/tracker';
import type { JobListItem } from '@/features/jobs/types';

/** The most jobs offered side by side; the Jobs tab has them all. */
export const MAX_JOBS = 8;

/**
 * Open applications worth practising for: interviews first, then the newest. The job the tab was
 * opened for always comes first, whatever its stage.
 */
export function practiceJobs(jobs: JobListItem[], wantedId?: string): JobListItem[] {
  const rank = (j: JobListItem) => (j.jobId === wantedId ? -1 : j.trackerStatus === 'interview' ? 0 : j.trackerStatus === 'assessment' ? 1 : 2);
  return jobs
    .filter((j) => j.jobId === wantedId || (!CLOSED_STAGES.includes(j.trackerStatus) && j.trackerStatus !== 'offer'))
    .sort((a, b) => rank(a) - rank(b) || (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0))
    .slice(0, MAX_JOBS);
}

/** The company's initials and steady colour, shared with every company mark in the app. */
export { colorIndex, initials } from '@/components/ui/company-mark';

/** What a round is made of, in the order it is asked. Read from the same plan the server writes questions to. */
export function roundStages(length: InterviewLength): { category: QuestionCategory; count: number }[] {
  const plan = ROUND_PLAN[length];
  return [...new Set(plan)].map((category) => ({ category, count: plan.filter((c) => c === category).length }));
}
