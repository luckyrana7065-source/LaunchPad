// Data access the job functions need, as an interface so handlers can be tested
// with in-memory fakes. The Supabase implementation is in supabase-store.ts.
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import type { OnboardingFitRow } from '../_shared/contracts/candidate.ts';
import type { SkillProgress } from '../_shared/contracts/fit-evidence.ts';
import type { JobFitResult, JobSummary } from '../_shared/contracts/job.ts';
import type { NormalizedJob } from './normalize.ts';

/** Columns returned to the app for a job (JobSummary). */
export const JOB_SUMMARY_COLUMNS =
  'id, title, company_name, location, work_mode, employment_type, required_skills, preferred_skills, experience_min, experience_max, education, salary_min, salary_max, salary_currency, salary_period, description_text, apply_url, deadline, created_at';

export type JobInsert = NormalizedJob & {
  source: 'user_screenshot';
  status: 'active';
  is_public: false;
  fingerprint: string | null;
  submitted_by: string;
};

export type InsertResult = { kind: 'inserted'; job: JobSummary } | { kind: 'conflict' };

export type { OnboardingFitRow };

export type ResumeFitRow = { id: string; content: unknown };

/** Applications still going: the ones skill gaps and match changes are about (as public.skill_gaps). */
export const OPEN_TRACKER_STATUSES = ['saved', 'applied', 'assessment', 'interview'] as const;

export interface JobStore {
  /** The person's own (non-employer) job with this fingerprint from ownFingerprint, if any. */
  findOwnJob(userId: string, fingerprint: string): Promise<JobSummary | null>;
  /** The person's own jobs, newest first, without those other people may be linked to. */
  listOwnJobs(userId: string): Promise<JobSummary[]>;
  /** A job shared under the old fingerprint, only if this person is already linked to it. */
  findLinkedJobByFingerprint(userId: string, fingerprint: string): Promise<JobSummary | null>;
  /** Updates what the person's own job says, after they added the posting again. */
  refreshOwnJob(userId: string, jobId: string, job: NormalizedJob): Promise<JobSummary>;
  /** Inserts a job; reports a unique-index conflict instead of throwing. */
  insertJob(row: JobInsert): Promise<InsertResult>;
  /** The job, only if this user is linked to it in user_jobs. */
  findLinkedJob(userId: string, jobId: string): Promise<JobSummary | null>;
  /** Those of these jobs the user is linked to. */
  findLinkedJobs(userId: string, jobIds: string[]): Promise<JobSummary[]>;
  /**
   * Creates or updates the user's links to these jobs. Only fit columns change on an existing link.
   * `unlock`: the person paid for these fits (a scan), so later re-checks are free.
   */
  saveFits(userId: string, fits: { jobId: string; fit: JobFitResult | null }[], opts?: { unlock?: boolean }): Promise<void>;
  /**
   * Takes one Job Fit check (the daily scan quota) for this job, at most once per job.
   * `linkOpen` puts a live public job on the person's list first.
   */
  unlockFit(userId: string, jobId: string, linkOpen: boolean): Promise<FitUnlock>;
  /** Those of these jobs whose fit the person has unlocked (scanned or checked). */
  unlockedJobIds(userId: string, jobIds: string[]): Promise<Set<string>>;
  /** The person's open jobs (OPEN_TRACKER_STATUSES) whose fit they unlocked, most recently added first. */
  listOpenFitJobs(userId: string, limit: number): Promise<JobSummary[]>;
}

export type FitUnlock = 'already' | 'unlocked' | 'quota' | 'not_found';

export interface CandidateStore {
  /** That résumé if it belongs to the user. Without an id: the primary résumé, else the most recently updated. */
  findResume(userId: string, resumeId?: string): Promise<ResumeFitRow | null>;
  /** The user's copies tailored to these jobs, oldest change first. */
  listTailoredResumes(userId: string, jobIds: string[]): Promise<(ResumeFitRow & { jobId: string })[]>;
  /** Display names of the user's skills (user_skills → skills). */
  listSkillNames(userId: string): Promise<string[]>;
  findOnboarding(userId: string): Promise<OnboardingFitRow | null>;
  /** Skills with a sprint badge (verified), and those with a finished sprint above "Basics" but no badge (practised). */
  listSkillProgress(userId: string): Promise<SkillProgress>;
}

export interface QuotaStore {
  /** Takes one unit; false when the daily limit is reached. */
  consume(userId: string, feature: AiFeature): Promise<boolean>;
  refund(userId: string, feature: AiFeature): Promise<void>;
}

export type Store = JobStore & CandidateStore & QuotaStore;
