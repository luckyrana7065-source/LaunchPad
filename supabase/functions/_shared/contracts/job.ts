// Job extraction and Job Fit contracts, shared by the job-from-screenshot Edge
// Function and the app.
import { z } from 'zod';

export const WORK_MODES = ['onsite', 'remote', 'hybrid', 'unknown'] as const;
export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'internship', 'contract', 'temporary', 'unknown'] as const;
export const SALARY_PERIODS = ['year', 'month', 'hour', 'unknown'] as const;

/** What the vision model returns for one or more screenshots of a single job posting. */
export const ExtractedJobSchema = z.object({
  isJobPosting: z.boolean().describe('false if the images do not show a job posting'),
  title: z.string().max(160),
  companyName: z.string().max(160).nullable(),
  location: z.string().max(160).nullable(),
  workMode: z.enum(WORK_MODES),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  requiredSkills: z.array(z.string().max(60)).max(40).describe('Skills the posting says are required / must-have'),
  preferredSkills: z.array(z.string().max(60)).max(40).describe('Nice-to-have / preferred / bonus skills'),
  experienceMin: z.number().nullable().describe('Minimum years of experience, null if not stated'),
  experienceMax: z.number().nullable(),
  education: z.string().max(200).nullable(),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  salaryCurrency: z.string().max(3).nullable().describe('ISO 4217 code such as INR or USD'),
  salaryPeriod: z.enum(SALARY_PERIODS),
  descriptionText: z.string().max(20000).describe('The job description text as shown, in reading order'),
  applyUrl: z.string().max(500).nullable(),
  deadline: z.string().nullable().describe('Application deadline as YYYY-MM-DD, null if not stated'),
});
export type ExtractedJob = z.infer<typeof ExtractedJobSchema>;

/**
 * Job Fit % = 100 × (0.40·Rq + 0.15·Pf + 0.15·Ex + 0.10·Ed + 0.10·Kw + 0.10·Lo) − knock-out penalties.
 * Each component is 0..1. Implemented in _shared/contracts/job-fit.ts.
 */
export const JOB_FIT_WEIGHTS = {
  requiredSkills: 0.4,
  preferredSkills: 0.15,
  experience: 0.15,
  education: 0.1,
  keywords: 0.1,
  location: 0.1,
} as const;
export type JobFitComponent = keyof typeof JOB_FIT_WEIGHTS;

export type JobFitKnockout = {
  /** requirements_unclear is a note, not a penalty: the post didn't show what it needs. */
  id: 'experience_gap' | 'education_below_minimum' | 'location_mismatch' | 'missing_core_skills' | 'requirements_unclear' | 'missing_credential' | 'overqualified';
  penalty: number; // points subtracted from the 0-100 score
  message: string; // plain-English, shown to the user
};

export type JobFitResult = {
  score: number; // 0-100 integer
  components: Record<JobFitComponent, number>; // each 0..1
  matchedSkills: string[];
  missingRequiredSkills: string[];
  missingPreferredSkills: string[];
  knockouts: JobFitKnockout[];
  /** 2: missing requirements are read from the title and description, never counted as met. */
  formulaVersion: 1 | 2;
};

/** The current Job Fit formula. A saved score from an older one is re-checked when opened. */
export const JOB_FIT_FORMULA_VERSION = 2;

/** What the candidate side brings to a fit calculation. */
export type CandidateFitInput = {
  skills: string[]; // display names, from résumé + user_skills
  resumeText: string; // full plain text of the résumé, for keyword coverage
  yearsExperience: number; // total years, from résumé dates (or onboarding level)
  educationLevel: number | null; // 1..5, same scale as onboarding_profiles.education_level
  city: string | null;
  openToRelocate: boolean | null;
  remotePreferred: boolean | null;
};

/** Job row fields the app shows (subset of public.jobs). */
export type JobSummary = {
  id: string;
  title: string;
  company_name: string | null;
  location: string | null;
  work_mode: (typeof WORK_MODES)[number];
  employment_type: (typeof EMPLOYMENT_TYPES)[number] | null;
  required_skills: string[];
  preferred_skills: string[];
  experience_min: number | null;
  experience_max: number | null;
  education: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: (typeof SALARY_PERIODS)[number] | null;
  description_text: string | null;
  apply_url: string | null;
  deadline: string | null;
  created_at: string;
};

// ---- job-rescore ------------------------------------------------------------
// POST { jobId, resumeId? } → { fit }. Recomputes Job Fit with no AI call and no quota.

export const JobRescoreRequestSchema = z.object({
  jobId: z.string().uuid(),
  /** Score against this résumé (e.g. a tailored copy); defaults to the primary résumé. */
  resumeId: z.string().uuid().optional(),
});
export type JobRescoreRequest = z.infer<typeof JobRescoreRequestSchema>;
export type JobRescoreResponse = { fit: JobFitResult | null };
