import type { JobSummary } from '@contracts/job';
import { EMPTY_RESUME, type ResumeContent } from '@contracts/resume';
import { resumeToPlainText } from '@contracts/resume-text';

/**
 * A résumé as plain text for a shared example, without the contact block (name, phone, email,
 * links): the AI's mistakes never depend on them, so they are never shared.
 */
export function resumeExampleText(resume: ResumeContent): string {
  return resumeToPlainText({ ...resume, contact: EMPTY_RESUME.contact });
}

/** Bullets before and after, one per line, for a shared "rewrite" example. */
export function bulletsExample(pairs: { original: string; improved: string }[]): { input: string; output: string } {
  return { input: pairs.map((p) => `- ${p.original}`).join('\n'), output: pairs.map((p) => `- ${p.improved}`).join('\n') };
}

/** What the AI read from a job post, as plain text. The screenshots themselves are never kept, so this is all that can be shared. */
export function jobExampleText(job: JobSummary): string {
  const line = (label: string, v: unknown) => (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) ? null : `${label}: ${Array.isArray(v) ? v.join(', ') : String(v)}`);
  return [
    line('Title', job.title),
    line('Company', job.company_name),
    line('Location', job.location),
    line('Work mode', job.work_mode),
    line('Type', job.employment_type),
    line('Required skills', job.required_skills),
    line('Preferred skills', job.preferred_skills),
    line('Experience', job.experience_min !== null || job.experience_max !== null ? `${job.experience_min ?? '?'}-${job.experience_max ?? '?'} years` : null),
    line('Education', job.education),
    line('Salary', job.salary_min !== null || job.salary_max !== null ? `${job.salary_min ?? '?'}-${job.salary_max ?? '?'} ${job.salary_currency ?? ''} ${job.salary_period ?? ''}`.trim() : null),
    line('Deadline', job.deadline),
    line('Description', job.description_text),
  ]
    .filter((l): l is string => l !== null)
    .join('\n');
}
