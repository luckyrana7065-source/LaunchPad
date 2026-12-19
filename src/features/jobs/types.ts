import type { JobFitResult, JobSummary } from '@contracts/job';
import { i18n } from '@/i18n';

/** public.tracker_status, in pipeline order. */
export const TRACKER_STATUSES = ['saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type TrackerStatus = (typeof TRACKER_STATUSES)[number];

/** Display label for a tracker status ("Saved", "Interviewing"…) in the current language. */
export function trackerLabel(status: TrackerStatus): string {
  return i18n.t(`jobs:tracker.${status}`);
}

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
