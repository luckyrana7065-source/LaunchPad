import type { ResumeContent } from '@contracts/resume.ts';
import type { AtsOptions, AtsReport } from './types';

/** STUB (workstream F implements): deterministic ATS score for a résumé. */
export function scoreResume(_resume: ResumeContent, _opts: AtsOptions = {}): AtsReport {
  return { score: 0, grade: 'needs_work', checks: [], matchedKeywords: [], missingKeywords: [], version: 1 };
}
