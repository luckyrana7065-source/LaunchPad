// Open jobs: jobs employers posted on NaukriSwitch (through the employer portal), live for every
// candidate, newest first. No Job Fit until the person asks: "Check your Job Fit" uses one of the
// day's checks (free: 3, scans included) and puts the job on their list with its fit. Apply opens
// the employer's own link; saving or applying puts the job on their list without a fit.
import type { JobFitResult, JobSummary } from '@contracts/job';
import { runQuery } from '@/lib/query';
import { createResource } from '@/lib/store/resource';
import { assertConfigured, supabase } from '@/lib/supabase';
import { JOB_COLUMNS, myJobs, rescoreJob, setTrackerStatus } from './api';
import { feedUrl, readFeed } from './open-jobs-feed';
import { toJobSummary } from './mappers';
import type { TrackerStatus } from './types';

/** The newest live jobs shown (the website's feed carries the same number). */
export const OPEN_JOBS_LIMIT = 100;

const toSummaries = (rows: unknown[]) => rows.map(toJobSummary).filter((j): j is JobSummary => j !== null).slice(0, OPEN_JOBS_LIMIT);

/** The database itself: for builds without a feed, and whenever the feed can't be read. */
async function listFromDatabase(): Promise<JobSummary[]> {
  assertConfigured();
  const rows = await runQuery<unknown[]>(() =>
    supabase
      .from('jobs')
      .select(JOB_COLUMNS)
      .eq('source', 'employer_posted')
      .eq('status', 'active')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(OPEN_JOBS_LIMIT),
  );
  return toSummaries(rows ?? []);
}

/**
 * The newest live jobs. From the website's cached feed when this build has one (no database query
 * however many people open Jobs), else, or if the feed fails, from the database.
 */
export async function listOpenJobs(): Promise<JobSummary[]> {
  const url = feedUrl();
  if (url) {
    try {
      return toSummaries(await readFeed(url));
    } catch {
      // The feed is down or unreachable: the database answers instead.
    }
  }
  return listFromDatabase();
}

/** Live employer jobs, shared by every screen that shows them. */
export const openJobs = createResource(listOpenJobs, { name: 'openJobs' });

/** Job Fit checks used and allowed today (India time). Scanning a job uses one too. */
export type FitChecks = { used: number; limit: number };

export async function loadFitChecks(): Promise<FitChecks> {
  assertConfigured();
  const rows = await runQuery<unknown[]>(() => supabase.rpc('my_fit_checks'));
  // This month's checks (public.my_fit_checks, since 20270111000001; it said daily_limit before).
  const row = (rows?.[0] ?? {}) as { used?: unknown; monthly_limit?: unknown; daily_limit?: unknown };
  return { used: Number(row.used) || 0, limit: Number(row.monthly_limit ?? row.daily_limit) || 0 };
}

/** Today's Job Fit checks, shared by the Jobs page, job pages and Scan. */
export const fitChecks = createResource(loadFitChecks, { name: 'fitChecks' });

/** Checks left today, or null while unknown. */
export const checksLeft = (c: FitChecks | undefined): number | null => (c ? Math.max(0, c.limit - c.used) : null);

/**
 * "Check your Job Fit" on an open job: the server puts it on the person's list and works out their
 * fit, using one of today's Job Fit checks (free plan: 3 a day, scans included). Fails with
 * quota_exceeded when none are left. A null fit means there was nothing to score against yet (no
 * résumé or skills): no check was used.
 */
export async function checkOpenJobFit(jobId: string): Promise<JobFitResult | null> {
  const { fit } = await rescoreJob(jobId, undefined, { open: true });
  await Promise.all([myJobs.load({ force: true }).catch(() => null), fitChecks.load({ force: true }).catch(() => null)]);
  return fit;
}

/** The person's status for each open job already on their list. */
export function listedStatus(jobId: string): TrackerStatus | null {
  return myJobs.snapshot().data?.find((j) => j.jobId === jobId)?.trackerStatus ?? null;
}

/**
 * Puts an open job on the person's list, without a fit (that's a Job Fit check). `applied` also moves it to
 * Applied (stamping the date and the résumé sent, as for every job). Safe to repeat.
 */
export async function saveOpenJob(jobId: string, opts: { applied?: boolean } = {}): Promise<void> {
  assertConfigured();
  await runQuery(() => supabase.rpc('save_public_job', { job: jobId }));
  // Saving doesn't work out the fit: that is a Job Fit check, which the person asks for.
  await myJobs.load({ force: true }).catch(() => null);
  const listed = myJobs.snapshot().data?.find((j) => j.jobId === jobId);
  if (opts.applied && listed && listed.trackerStatus === 'saved') {
    await setTrackerStatus(jobId, 'applied', { appliedAt: listed.appliedAt, hasAppliedResume: listed.hasAppliedResume });
  }
}
