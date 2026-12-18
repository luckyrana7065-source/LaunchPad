// Job Fit % (formula in job.ts). Pure: runs in the Edge Function and in app tests.
import type { CandidateFitInput, JobFitResult, JobSummary } from './job.ts';

export type JobFitJob = Pick<
  JobSummary,
  'required_skills' | 'preferred_skills' | 'experience_min' | 'experience_max' | 'education' | 'location' | 'work_mode' | 'description_text'
>;

/** STUB (workstream F implements). */
export function computeJobFit(_job: JobFitJob, _candidate: CandidateFitInput): JobFitResult {
  return {
    score: 0,
    components: { requiredSkills: 0, preferredSkills: 0, experience: 0, education: 0, keywords: 0, location: 0 },
    matchedSkills: [],
    missingRequiredSkills: [],
    missingPreferredSkills: [],
    knockouts: [],
    formulaVersion: 1,
  };
}
