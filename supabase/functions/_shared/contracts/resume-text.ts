// Pure helpers over ResumeContent, shared by the app (ATS) and the server (job fit).
import type { ResumeContent } from './resume.ts';

/**
 * STUB (workstream F implements): the résumé as plain text in reading order,
 * the way an ATS parser would see it.
 */
export function resumeToPlainText(_resume: ResumeContent): string {
  return '';
}

/** STUB (workstream F implements): total years of experience from dated roles, overlaps merged. */
export function yearsOfExperience(_resume: ResumeContent, _now: Date = new Date()): number {
  return 0;
}

/** STUB (workstream F implements): every skill named in the skills section, de-duplicated. */
export function resumeSkills(_resume: ResumeContent): string[] {
  return [];
}
