import { employmentLabel, formatSalary } from './format.ts';

/**
 * A live job, as the website's job board shows it (public.public_jobs): posted by a verified
 * company, or found by NaukriSwitch on the company's own careers site (found_by_naukriswitch).
 */
export type PublicJob = {
  id: string;
  title: string;
  company_name: string | null;
  location: string | null;
  work_mode: string;
  employment_type: string | null;
  required_skills: string[];
  preferred_skills: string[];
  experience_min: number | null;
  experience_max: number | null;
  education: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  description_text: string | null;
  apply_url: string | null;
  deadline: string | null;
  created_at: string;
  company_domain: string | null;
  found_by_naukriswitch: boolean;
};

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim() !== '') : []);

/** One row from the database, checked; null when it isn't a job. */
export function toPublicJob(row: unknown): PublicJob | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = str(r.id);
  const title = str(r.title);
  if (!id || !title) return null;
  return {
    id,
    title,
    company_name: str(r.company_name),
    location: str(r.location),
    work_mode: str(r.work_mode) ?? 'unknown',
    employment_type: str(r.employment_type),
    required_skills: strs(r.required_skills),
    preferred_skills: strs(r.preferred_skills),
    experience_min: num(r.experience_min),
    experience_max: num(r.experience_max),
    education: str(r.education),
    salary_min: num(r.salary_min),
    salary_max: num(r.salary_max),
    salary_currency: str(r.salary_currency),
    salary_period: str(r.salary_period),
    description_text: str(r.description_text),
    apply_url: str(r.apply_url)?.startsWith('https://') ? str(r.apply_url) : null,
    deadline: str(r.deadline),
    created_at: str(r.created_at) ?? new Date(0).toISOString(),
    company_domain: str(r.company_domain),
    found_by_naukriswitch: r.found_by_naukriswitch === true,
  };
}

export const toPublicJobs = (rows: unknown): PublicJob[] =>
  (Array.isArray(rows) ? rows : []).map(toPublicJob).filter((j): j is PublicJob => j !== null);

/** The page of one job on the site. */
export const jobPath = (id: string) => `/jobs/${encodeURIComponent(id)}/`;

const SCHEMA_TYPE: Record<string, string> = {
  full_time: 'FULL_TIME',
  part_time: 'PART_TIME',
  internship: 'INTERN',
  contract: 'CONTRACTOR',
  temporary: 'TEMPORARY',
};
const SCHEMA_PERIOD: Record<string, string> = { year: 'YEAR', month: 'MONTH', hour: 'HOUR' };

/**
 * schema.org JobPosting for a job's page, the format Google uses to show jobs in search.
 * Only what the post says: nothing is guessed (no salary, no address) when it isn't there.
 */
export function jobPostingJsonLd(job: PublicJob, siteUrl: string): Record<string, unknown> {
  const description = (job.description_text ?? [job.title, job.company_name].filter(Boolean).join(' at '))
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description,
    datePosted: job.created_at.slice(0, 10),
    url: `${siteUrl}${jobPath(job.id)}`,
    directApply: false,
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company_name ?? job.company_domain ?? 'Company',
      ...(job.company_domain ? { sameAs: `https://${job.company_domain}` } : {}),
    },
  };
  if (job.deadline) ld.validThrough = `${job.deadline}T23:59:59+05:30`;
  const type = job.employment_type ? SCHEMA_TYPE[job.employment_type] : undefined;
  if (type) ld.employmentType = type;
  if (job.work_mode === 'remote') {
    ld.jobLocationType = 'TELECOMMUTE';
    ld.applicantLocationRequirements = { '@type': 'Country', name: 'India' };
  }
  if (job.location) {
    ld.jobLocation = { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: job.location, addressCountry: 'IN' } };
  }
  const unit = job.salary_period ? SCHEMA_PERIOD[job.salary_period] : undefined;
  if (unit && (job.salary_min != null || job.salary_max != null)) {
    ld.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: (job.salary_currency ?? 'INR').toUpperCase(),
      value: {
        '@type': 'QuantitativeValue',
        unitText: unit,
        ...(job.salary_min != null ? { minValue: job.salary_min } : {}),
        ...(job.salary_max != null ? { maxValue: job.salary_max } : {}),
      },
    };
  }
  if (job.experience_min != null && job.experience_min > 0) {
    ld.experienceRequirements = { '@type': 'OccupationalExperienceRequirements', monthsOfExperience: Math.round(job.experience_min * 12) };
  }
  const skills = [...job.required_skills];
  if (skills.length) ld.skills = skills.join(', ');
  return ld;
}

/** JSON for a <script type="application/ld+json">: "<" escaped so text in a post can't end the tag. */
export const jsonLdScript = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Words to search a job by: title, company, place, skills, type. */
/** What a job card and the board's search need: the board sends only this to the browser. */
export type BoardJob = Omit<PublicJob, 'description_text' | 'apply_url' | 'education' | 'preferred_skills'>;
export function toBoardJob(job: PublicJob): BoardJob {
  const card: Partial<PublicJob> = { ...job };
  delete card.description_text;
  delete card.apply_url;
  delete card.education;
  delete card.preferred_skills;
  return card as BoardJob;
}

export function searchText(job: BoardJob): string {
  return [job.title, job.company_name, job.location, employmentLabel(job.employment_type), formatSalary(job), ...job.required_skills]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
