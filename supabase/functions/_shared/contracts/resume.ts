// Résumé document: the single shape stored in public.resumes.content, edited by the
// app, produced by the resume-ai Edge Function, scored by the ATS engine and
// rendered to PDF. Shared by the app (via @contracts/resume) and Deno functions.
import { z } from 'zod';

/**
 * Résumé dates are "YYYY-MM", or just "YYYY" when the person only knows the year
 * (most freshers write "2022–2025"), or "" when unknown. End dates use null for "Present".
 * A month is never guessed: a year alone stays a year alone.
 */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
/** A year alone, "YYYY". */
export const YEAR_PATTERN = /^\d{4}$/;
/** Any valid stored date: "YYYY" or "YYYY-MM" (not ""). */
export const RESUME_DATE_PATTERN = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
/**
 * The pattern the AI is shown in the structured-output schema ("" allowed). Kept simple on
 * purpose; the stricter RESUME_DATE_PATTERN is applied to the answer by the server guards.
 */
export const DATE_SCHEMA_PATTERN = '^(\\d{4}(-\\d{2})?)?$';

/** True for "YYYY" or "YYYY-MM". */
export function isResumeDate(value: string | null | undefined): boolean {
  return typeof value === 'string' && RESUME_DATE_PATTERN.test(value);
}

export const LIMITS = {
  textShort: 120,
  textMedium: 300,
  summary: 600,
  bullet: 300,
  bulletsPerItem: 8,
  experience: 12,
  projects: 10,
  education: 6,
  skillGroups: 8,
  skillsPerGroup: 30,
  certifications: 15,
  achievements: 12,
  languages: 10,
  links: 5,
} as const;

/**
 * How many résumés one account can keep. The database trigger `enforce_resume_limit()`
 * uses the same numbers; `src/features/resume/limits.test.ts` keeps the two in sync.
 */
export const RESUME_LIMITS = { free: 3, pro: 20 } as const;

const short = z.string().max(LIMITS.textShort);
// Not enforced with .regex(): one odd date must never reject a whole résumé or AI answer.
// The pattern still reaches the model through the JSON schema, and the guards and
// normalizeContent clean what comes back.
const month = z.string().meta({
  description: 'Date as YYYY-MM, or the year alone as YYYY when no month is given (never invent a month), or an empty string if unknown',
  pattern: DATE_SCHEMA_PATTERN,
});

export const ContactSchema = z.object({
  fullName: short,
  email: z.string().max(LIMITS.textShort).describe('Email address, or an empty string'),
  phone: z.string().max(40).describe('Phone number as written, or an empty string'),
  location: short.describe('City, State/Country, or an empty string'),
  links: z
    .array(z.object({ label: z.string().max(40), url: z.string().max(LIMITS.textMedium) }))
    .max(LIMITS.links)
    .describe('LinkedIn, GitHub, portfolio, etc.'),
});

export const ExperienceSchema = z.object({
  title: short,
  company: short,
  location: short,
  startDate: month,
  endDate: month.nullable().describe('null means this is the current role (Present)'),
  bullets: z.array(z.string().max(LIMITS.bullet)).max(LIMITS.bulletsPerItem),
});

export const ProjectSchema = z.object({
  name: short,
  role: short.describe('Role in the project, or an empty string'),
  link: z.string().max(LIMITS.textMedium).describe('URL, or an empty string'),
  startDate: month,
  endDate: month.nullable(),
  bullets: z.array(z.string().max(LIMITS.bullet)).max(LIMITS.bulletsPerItem),
});

export const EducationSchema = z.object({
  institution: short,
  degree: short.describe('e.g. B.Tech, B.Com, Class XII'),
  field: short.describe('Field of study, or an empty string'),
  startDate: month,
  endDate: month.nullable(),
  score: z.string().max(40).describe('e.g. "CGPA 8.4/10" or "86%", or an empty string'),
});

export const SkillGroupSchema = z.object({
  label: z.string().max(40).describe('e.g. "Languages", "Tools", "Soft skills"'),
  items: z.array(z.string().max(60)).max(LIMITS.skillsPerGroup),
});

export const CertificationSchema = z.object({
  name: short,
  issuer: short,
  date: month,
});

export const ResumeContentSchema = z.object({
  contact: ContactSchema,
  headline: short.describe('Target job title, e.g. "Data Analyst", or an empty string'),
  summary: z.string().max(LIMITS.summary).describe('2-3 sentence professional summary, or an empty string'),
  experience: z.array(ExperienceSchema).max(LIMITS.experience),
  projects: z.array(ProjectSchema).max(LIMITS.projects),
  education: z.array(EducationSchema).max(LIMITS.education),
  skills: z.array(SkillGroupSchema).max(LIMITS.skillGroups),
  certifications: z.array(CertificationSchema).max(LIMITS.certifications),
  achievements: z.array(z.string().max(LIMITS.bullet)).max(LIMITS.achievements),
  languages: z.array(z.string().max(40)).max(LIMITS.languages),
});

export type ResumeContent = z.infer<typeof ResumeContentSchema>;
export type ResumeExperience = z.infer<typeof ExperienceSchema>;
export type ResumeProject = z.infer<typeof ProjectSchema>;
export type ResumeEducation = z.infer<typeof EducationSchema>;
export type ResumeSkillGroup = z.infer<typeof SkillGroupSchema>;
export type ResumeCertification = z.infer<typeof CertificationSchema>;

export const EMPTY_RESUME: ResumeContent = {
  contact: { fullName: '', email: '', phone: '', location: '', links: [] },
  headline: '',
  summary: '',
  experience: [],
  projects: [],
  education: [],
  skills: [],
  certifications: [],
  achievements: [],
  languages: [],
};

/** ATS-safe templates only: single column, real text, standard headings. */
export const RESUME_TEMPLATES = ['classic', 'modern', 'compact'] as const;
export type ResumeTemplate = (typeof RESUME_TEMPLATES)[number];

/** Row of public.resumes as the app reads it. */
export type ResumeRow = {
  id: string;
  user_id: string;
  title: string;
  template: ResumeTemplate;
  content: ResumeContent;
  target_role_id: string | null;
  target_job_id: string | null;
  ats_score: number | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
};
