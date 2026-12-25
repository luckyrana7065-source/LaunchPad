import type { JobFitResult, JobSummary } from '@contracts/job';
import { z } from 'zod';
import { i18n } from '@/i18n';

/** public.tracker_status, in pipeline order. */
export const TRACKER_STATUSES = ['saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type TrackerStatus = (typeof TRACKER_STATUSES)[number];

/** Display label for a tracker status ("Saved", "Interviewing"…) in the current language. */
export function trackerLabel(status: TrackerStatus): string {
  return i18n.t(`jobs:tracker.${status}`);
}

/** One row in "Your jobs". */
export const JobListItemSchema = z.object({
  jobId: z.string(),
  title: z.string(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  fitScore: z.number().nullable(),
  /** The Job Fit formula the saved score came from (1 for scores saved before versions). */
  fitVersion: z.number(),
  /** The person paid for this job's fit (scanned it, or used a Job Fit check): re-checks are free. */
  fitUnlocked: z.boolean(),
  trackerStatus: z.enum(TRACKER_STATUSES),
  /** When the user added this job (ISO). */
  addedAt: z.string(),
  appliedAt: z.string().nullable(),
  /** The follow-up reminder (ISO), if set. */
  nextFollowupAt: z.string().nullable(),
  /** Interview times (ISO), oldest first. */
  interviewDates: z.array(z.string()),
  /** The post's last day to apply (YYYY-MM-DD), when it states one. */
  deadline: z.string().nullable(),
  /** A résumé is linked as the one sent. */
  hasAppliedResume: z.boolean(),
});
export type JobListItem = z.infer<typeof JobListItemSchema>;

/** The résumé sent with an application, frozen when it was linked. `id` is null-safe: the résumé may since be deleted. */
export type AppliedResume = { id: string | null; title: string };

/** Fields the person edits on an application. */
export type ApplicationPatch = {
  appliedAt?: string | null;
  nextFollowupAt?: string | null;
  interviewDates?: string[];
  notes?: string;
  appliedResumeId?: string | null;
};

/** Most interview dates kept per job (database check). */
export const MAX_INTERVIEWS = 10;
/** Longest note (database check). */
export const NOTES_MAX = 5000;

/** Everything the job detail screen shows. */
export type UserJobDetail = {
  job: JobSummary;
  fit: JobFitResult | null;
  /** See JobListItem.fitUnlocked: false = an open job saved without a check; its fit costs one. */
  fitUnlocked: boolean;
  trackerStatus: TrackerStatus;
  appliedAt: string | null;
  nextFollowupAt: string | null;
  interviewDates: string[];
  notes: string;
  appliedResume: AppliedResume | null;
  /**
   * Shown straight after a scan, before the saved application (status, dates, notes) has been read.
   * Those fields are then placeholders: never show them as the person's own, or save over them.
   */
  partial?: boolean;
};

/** job-rescore response, from the shared contracts. */
export type { JobRescoreResponse } from '@contracts/job';
