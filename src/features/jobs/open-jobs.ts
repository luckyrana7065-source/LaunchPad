// Open jobs: jobs employers posted on NaukriSwitch (through the employer portal), live for every
// candidate. Each shows the person's Job Fit, worked out on the phone with the same shared code the
// server uses, so browsing costs no request per job. Apply opens the employer's own link; saving
// or applying puts the job on the person's list (the tracker), where its fit is saved as usual.
import { buildCandidate, type OnboardingFitRow } from '@contracts/candidate.ts';
import { computeJobFit } from '@contracts/job-fit.ts';
import type { JobFitResult, JobSummary } from '@contracts/job';
import type { ResumeContent } from '@contracts/resume.ts';
import { getResume, myResumes } from '@/features/resume/api';
import { loadUserSkills } from '@/features/resume/sources';
import { loadOnboardingFit } from '@/features/resume/tailor/api';
import { runQuery } from '@/lib/query';
import { createResource } from '@/lib/store/resource';
import { assertConfigured, supabase } from '@/lib/supabase';
import { JOB_COLUMNS, myJobs, rescoreJob, setTrackerStatus } from './api';
import { feedUrl, readFeed } from './open-jobs-feed';
import { toJobSummary } from './mappers';
import type { TrackerStatus } from './types';

/** The newest live jobs shown; more than a phone list needs, few enough to score on the phone. */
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

/** What the person's Job Fit is worked out from: their main résumé, skills and onboarding answers. */
export type FitBasis = { resume: ResumeContent | null; skillNames: string[]; onboarding: OnboardingFitRow | null };

export async function loadFitBasis(): Promise<FitBasis> {
  const [resume, skills, onboarding] = await Promise.all([
    myResumes
      .load()
      .then((list) => (list[0] ? getResume(list[0].id) : null))
      .then((row) => row?.content ?? null)
      .catch(() => null),
    loadUserSkills().catch(() => []),
    loadOnboardingFit().catch(() => null),
  ]);
  return { resume, skillNames: skills.map((s) => s.name), onboarding };
}

export type OpenJob = { job: JobSummary; fit: JobFitResult | null };

/** Each job with the person's fit: best fit first, then newest. No basis yet: newest first, no scores. */
export function fitOpenJobs(jobs: JobSummary[], basis: FitBasis | null, now: Date = new Date()): OpenJob[] {
  const candidate = basis ? buildCandidate(basis, now) : null;
  return jobs
    .map((job) => ({ job, fit: candidate ? computeJobFit(job, candidate) : null }))
    .sort((a, b) => (b.fit?.score ?? -1) - (a.fit?.score ?? -1) || b.job.created_at.localeCompare(a.job.created_at));
}

/** The person's status for each open job already on their list. */
export function listedStatus(jobId: string): TrackerStatus | null {
  return myJobs.snapshot().data?.find((j) => j.jobId === jobId)?.trackerStatus ?? null;
}

/**
 * Puts an open job on the person's list and saves its fit there. `applied` also moves it to
 * Applied (stamping the date and the résumé sent, as for every job). Safe to repeat.
 */
export async function saveOpenJob(jobId: string, opts: { applied?: boolean } = {}): Promise<void> {
  assertConfigured();
  await runQuery(() => supabase.rpc('save_public_job', { job: jobId }));
  // The list reads it again with its new row; a failed fit is worked out again on the job's page.
  await rescoreJob(jobId).catch(() => null);
  await myJobs.load({ force: true }).catch(() => null);
  const listed = myJobs.snapshot().data?.find((j) => j.jobId === jobId);
  if (opts.applied && listed && listed.trackerStatus === 'saved') {
    await setTrackerStatus(jobId, 'applied', { appliedAt: listed.appliedAt, hasAppliedResume: listed.hasAppliedResume });
  }
}
