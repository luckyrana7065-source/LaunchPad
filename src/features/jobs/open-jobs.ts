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

/** The newest live jobs loaded at first: the website's feed carries the same number. */
export const OPEN_JOBS_LIMIT = 100;
/** Open jobs shows this many at first, and each "Load more" this many more. */
export const OPEN_JOBS_PAGE = 50;

/** The live jobs loaded so far, and what is known of the rest. */
export type OpenJobs = {
  /** Newest first: the first OPEN_JOBS_LIMIT, then each page "Load more" read. */
  jobs: JobSummary[];
  /**
   * How many jobs are live in all: from the feed (as of its last rebuild, at most 5 minutes ago)
   * or the database. Null when it couldn't be read (an older feed): the list still works.
   */
  total: number | null;
  /** Older jobs may be left to read. */
  more: boolean;
};

const toJobs = (rows: unknown[]) => rows.map(toJobSummary).filter((j): j is JobSummary => j !== null);

/** Older jobs are left when the count says so, or, without one, when the read came back full. */
const moreAfter = (read: number, total: number | null, full: number) => (total === null ? read >= full : total > read);

/** The database itself: for builds without a feed, and whenever the feed can't be read. */
async function listFromDatabase(): Promise<OpenJobs> {
  assertConfigured();
  const [rows, total] = await Promise.all([
    runQuery<unknown[]>(() =>
      supabase
        .from('jobs')
        .select(JOB_COLUMNS)
        .eq('source', 'employer_posted')
        .eq('status', 'active')
        .eq('is_public', true)
        // In public_jobs' order, so "Load more" carries on exactly after the last one.
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(OPEN_JOBS_LIMIT),
    ),
    // Without the count the list still shows (it just doesn't say how many there are).
    runQuery<unknown>(() => supabase.rpc('public_jobs_count')).then(countOf, () => null),
  ]);
  const read = rows ?? [];
  return { jobs: toJobs(read).slice(0, OPEN_JOBS_LIMIT), total, more: moreAfter(read.length, total, OPEN_JOBS_LIMIT) };
}

const countOf = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);

/**
 * The newest live jobs, and how many there are. From the website's cached feed when this build has
 * one (no database query however many people open Jobs), else, or if the feed fails, from the
 * database.
 */
export async function listOpenJobs(): Promise<OpenJobs> {
  const url = feedUrl();
  if (url) {
    try {
      const feed = await readFeed(url);
      return { jobs: toJobs(feed.jobs).slice(0, OPEN_JOBS_LIMIT), total: feed.total, more: moreAfter(feed.jobs.length, feed.total, OPEN_JOBS_LIMIT) };
    } catch {
      // The feed is down or unreachable: the database answers instead.
    }
  }
  return listFromDatabase();
}

/** Live employer jobs, shared by every screen that shows them. */
export const openJobs = createResource(listOpenJobs, { name: 'openJobs' });

let readingMore: Promise<void> | null = null;

/**
 * "Load more" past the jobs already loaded: the next OPEN_JOBS_PAGE live jobs after the last one,
 * from the database (public_jobs_after), added to the list. Only people who page past the first
 * OPEN_JOBS_LIMIT ask the database. Rejects when they can't be read; the list stays as it was.
 */
export function loadMoreOpenJobs(): Promise<void> {
  const now = openJobs.snapshot().data;
  const last = now?.jobs[now.jobs.length - 1];
  if (!now?.more || !last) return Promise.resolve();
  if (readingMore) return readingMore;
  readingMore = (async () => {
    const rows = (await runQuery<unknown[]>(() => supabase.rpc('public_jobs_after', { after_created: last.created_at, after_id: last.id, max_jobs: OPEN_JOBS_PAGE }))) ?? [];
    const page = toJobs(rows);
    openJobs.update((prev) => {
      // The list was read again meanwhile (it no longer ends where this page starts): keep it as
      // it is; the next "Load more" starts from its own last job. Also makes this repeatable.
      if (prev.jobs[prev.jobs.length - 1]?.id !== last.id) return prev;
      const seen = new Set(prev.jobs.map((j) => j.id));
      const jobs = [...prev.jobs, ...page.filter((j) => !seen.has(j.id))];
      // A full page, and fewer jobs than the count: more may be left (no empty read at the end).
      const more = rows.length >= OPEN_JOBS_PAGE && (prev.total === null || jobs.length < prev.total);
      // At the end, the count is what was read: the list and its count always agree there.
      return { jobs, total: more ? prev.total : jobs.length, more };
    });
  })().finally(() => {
    readingMore = null;
  });
  return readingMore;
}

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
