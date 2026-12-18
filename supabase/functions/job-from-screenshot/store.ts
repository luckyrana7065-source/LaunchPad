// Data access the job functions need, as an interface so handlers can be tested
// with in-memory fakes. The Supabase implementation is in supabase-store.ts.
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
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

/** onboarding_profiles columns used for Job Fit. */
export type OnboardingFitRow = {
  education_level: number | null;
  experience_level: string | null;
  preferred_city: string | null;
  open_to_relocate: boolean | null;
  remote_preferred: boolean | null;
};

export type ResumeFitRow = { id: string; content: unknown };

export interface JobStore {
  /** A screenshot-sourced (non-employer) job with this fingerprint, if any. */
  findJobByFingerprint(fingerprint: string): Promise<JobSummary | null>;
  /** Inserts a job; reports a unique-index conflict instead of throwing. */
  insertJob(row: JobInsert): Promise<InsertResult>;
  /** The job, only if this user is linked to it in user_jobs. */
  findLinkedJob(userId: string, jobId: string): Promise<JobSummary | null>;
  /** Creates or updates the user's link to a job. Only fit columns change on an existing link. */
  upsertUserJob(userId: string, jobId: string, fit: JobFitResult | null): Promise<void>;
}

export interface CandidateStore {
  /** That résumé if it belongs to the user; else the primary one, else the most recently updated. */
  findResume(userId: string, resumeId?: string): Promise<ResumeFitRow | null>;
  /** Display names of the user's skills (user_skills → skills). */
  listSkillNames(userId: string): Promise<string[]>;
  findOnboarding(userId: string): Promise<OnboardingFitRow | null>;
}

export interface QuotaStore {
  /** Takes one unit; false when the daily limit is reached. */
  consume(userId: string, feature: AiFeature): Promise<boolean>;
  refund(userId: string, feature: AiFeature): Promise<void>;
}

export type Store = JobStore & CandidateStore & QuotaStore;
