// Job extraction and Job Fit contracts, shared by the job-from-screenshot Edge
// Function and the app.
import type { CandidateProfile, SkillCheck } from './fit-evidence.ts';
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
 * Job Fit % = 100 × Σ weight·component − knock-out penalties, capped for outright rejections.
 * Each component is 0..1. The weights depend on the job's level, as HR matching engines shift
 * them with the job: skills and education matter most for entry-level posts, relevant experience
 * and role fit for senior ones. Implemented in _shared/contracts/job-fit.ts.
 */
export const JOB_FIT_WEIGHTS = {
  requiredSkills: 0.34,
  preferredSkills: 0.12,
  experience: 0.16,
  role: 0.12,
  education: 0.07,
  keywords: 0.09,
  location: 0.1,
} as const;
export type JobFitComponent = keyof typeof JOB_FIT_WEIGHTS;

/** Which weights a job uses: entry (0–2 years, trainee titles), mid, or senior (5+ years, lead titles). */
export const JOB_FIT_BANDS = ['entry', 'mid', 'senior'] as const;
export type JobFitBand = (typeof JOB_FIT_BANDS)[number];
export const JOB_FIT_PROFILES: Record<JobFitBand, Record<JobFitComponent, number>> = {
  entry: { requiredSkills: 0.38, preferredSkills: 0.12, experience: 0.08, role: 0.07, education: 0.15, keywords: 0.1, location: 0.1 },
  mid: JOB_FIT_WEIGHTS,
  senior: { requiredSkills: 0.28, preferredSkills: 0.1, experience: 0.2, role: 0.2, education: 0.05, keywords: 0.07, location: 0.1 },
};

export type JobFitKnockout = {
  /** requirements_unclear is a note, not a penalty: the post didn't show what it needs. */
  id:
    | 'experience_gap'
    | 'education_below_minimum'
    | 'location_mismatch'
    | 'missing_core_skills'
    | 'requirements_unclear'
    | 'missing_credential'
    | 'overqualified'
    | 'leadership_gap'
    | 'field_mismatch';
  penalty: number; // points subtracted from the 0-100 score
  message: string; // plain-English, shown to the user
};

/** One job skill, and where the résumé shows it (see fit-evidence.ts). */
export type JobFitSkill = SkillCheck;

export type JobFitResult = {
  score: number; // 0-100 integer
  components: Record<JobFitComponent, number>; // each 0..1
  /** The weights this job used (they add up to 1). Missing on scores saved before formula 3. */
  weights?: Record<JobFitComponent, number>;
  band?: JobFitBand;
  matchedSkills: string[];
  missingRequiredSkills: string[];
  missingPreferredSkills: string[];
  /** Every job skill checked, with its evidence. Missing on scores saved before formula 3. */
  skills?: JobFitSkill[];
  /** Years in roles like this one (total years count less when the roles were different). */
  relevantYears?: number;
  knockouts: JobFitKnockout[];
  /**
   * 2: missing requirements are read from the title and description, never counted as met.
   * 3: evidence and recency of skills, related skills, relevant years, role fit, field of study,
   *    industry and weights by job level.
   * 4: only the part of the post about the job is read, soft and unrecognised skills weigh half, and
   *    the missing-skills penalty grows with the gap: two readings of one post score alike.
   * 5: ordinary words are no longer read as skills ("in a short time", "excel in your role").
   * 6: a skill verified in a sprint counts like a certification, one practised in sprints a little
   *    more than one only listed.
   */
  formulaVersion: JobFitFormulaVersion;
};

export const JOB_FIT_FORMULA_VERSIONS = [1, 2, 3, 4, 5, 6] as const;
export type JobFitFormulaVersion = (typeof JOB_FIT_FORMULA_VERSIONS)[number];

/** The current Job Fit formula. A saved score from an older one is re-checked when opened. */
export const JOB_FIT_FORMULA_VERSION = 6;

/** What the candidate side brings to a fit calculation. */
export type CandidateFitInput = {
  skills: string[]; // display names, from résumé + user_skills
  resumeText: string; // plain text of the résumé without contact details, for keyword coverage
  yearsExperience: number; // total years, from résumé dates (or onboarding level)
  educationLevel: number | null; // 1..5, same scale as onboarding_profiles.education_level
  city: string | null;
  openToRelocate: boolean | null;
  remotePreferred: boolean | null;
  /** The résumé section by section (formula 3). Without it, skills count as listed, years as relevant. */
  profile?: CandidateProfile;
  /** Skills proven in a sprint's "Prove it" level (formula 6); also in `skills`. They count like a certification. */
  verifiedSkills?: string[];
  /** Skills practised in sprints, not proven yet (formula 6): a little more than only listed, when listed. */
  practisedSkills?: string[];
};

/** Job row fields the app shows (subset of public.jobs). */
export type JobSummary = {
  id: string;
  title: string;
  company_name: string | null;
  /** An open job NaukriSwitch found on the company's careers site (the company didn't post it). */
  found_by_naukriswitch?: boolean;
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
// Recomputes Job Fit with no AI call and no quota.
//   POST { jobId, resumeId? } → { fit }
//   POST { jobId, jobIds }    → { fit, fits }: several jobs in one request. `jobId` is one of them, so a
//   server without `jobIds` still answers for that one.

/** Jobs re-scored in one request: about a quarter of a second of computing for long postings, of the two allowed. */
export const RESCORE_MAX_JOBS = 25;
export const JobRescoreRequestSchema = z.object({
  jobId: z.string().uuid(),
  jobIds: z.array(z.string().uuid()).min(1).max(RESCORE_MAX_JOBS).optional(),
  /** Score against this résumé (e.g. a tailored copy); defaults to the job's tailored copy, else the main résumé. */
  resumeId: z.string().uuid().optional(),
  /** "Check your Job Fit" on an open job not on the person's list yet: put it there first. */
  open: z.boolean().optional(),
});
export type JobRescoreRequest = z.infer<typeof JobRescoreRequestSchema>;
export type JobRescoreResponse = {
  /** For `jobId`. */
  fit: JobFitResult | null;
  /** With `jobIds`: one entry per job still on the person's list. */
  fits?: { jobId: string; fit: JobFitResult | null }[];
};
