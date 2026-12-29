// Test data for the Jobs feature's tests. Never imported by the app.
import type { JobSummary } from '@contracts/job';
import type { SuggestionProfile } from '../suggest';

/** An open job as the app holds it: a full-time on-site Data Analyst at Acme in Pune, unless changed. */
export const openJob = (id: string, overrides: Partial<JobSummary> = {}): JobSummary => ({
  id,
  title: 'Data Analyst',
  company_name: 'Acme',
  location: 'Pune',
  work_mode: 'onsite',
  employment_type: 'full_time',
  required_skills: [],
  preferred_skills: [],
  experience_min: null,
  experience_max: null,
  education: null,
  salary_min: null,
  salary_max: null,
  salary_currency: null,
  salary_period: 'unknown',
  description_text: null,
  apply_url: `https://acme.example/jobs/${id}`,
  deadline: null,
  created_at: '2027-01-01T00:00:00Z',
  ...overrides,
});

/** A profile with nothing in it, unless changed. */
export const suggestionProfile = (overrides: Partial<SuggestionProfile> = {}): SuggestionProfile => ({
  goal: null,
  roles: [],
  skills: [],
  years: null,
  city: null,
  relocate: null,
  remote: null,
  ...overrides,
});
