import type { JobFitResult, JobSummary } from '@contracts/job';

/** public.tracker_status, in pipeline order. */
export const TRACKER_STATUSES = ['saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type TrackerStatus = (typeof TRACKER_STATUSES)[number];

export const TRACKER_LABELS: Record<TrackerStatus, string> = {
  saved: 'Saved',
  applied: 'Applied',
  assessment: 'Assessment',
  interview: 'Interviewing',
  offer: 'Offer',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn',
};

/** One row in "Your jobs". */
export type JobListItem = {
  jobId: string;
  title: string;
  company: string | null;
  location: string | null;
  fitScore: number | null;
  trackerStatus: TrackerStatus;
  /** When the user added this job (ISO). */
  addedAt: string;
};

/** Everything the job detail screen shows. */
export type UserJobDetail = {
  job: JobSummary;
  fit: JobFitResult | null;
  trackerStatus: TrackerStatus;
  appliedAt: string | null;
};

/** job-rescore response (defined in supabase/functions/job-rescore/handler.ts). */
export type JobRescoreResponse = { fit: JobFitResult | null };
