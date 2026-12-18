// ATS report contract. Implemented by workstream F (score.ts, ats-panel.tsx);
// used by the résumé editor (workstream E) and the job screens (workstream H).

/** What the user can tap to fix a failing check. The editor decides how to act on it. */
export type AtsFixAction =
  | { kind: 'edit_section'; section: 'contact' | 'headline' | 'summary' | 'experience' | 'projects' | 'education' | 'skills' }
  | { kind: 'rewrite_bullets'; section: 'experience' | 'projects'; index: number }
  | { kind: 'write_summary' }
  | { kind: 'add_keywords'; keywords: string[] };

export type AtsCheck = {
  id: string; // stable, e.g. 'contact.email', 'bullets.metrics'
  category: 'parse' | 'contact' | 'sections' | 'content' | 'keywords' | 'length';
  label: string; // short, plain English: "Bullets show numbers"
  weight: number; // max points; all weights sum to 100
  points: number; // 0..weight
  passed: boolean; // points >= 0.8 * weight
  tip: string | null; // how to fix, null when passed
  fix: AtsFixAction | null;
};

export type AtsReport = {
  score: number; // 0-100 integer, the sum of points
  grade: 'needs_work' | 'good' | 'ats_ready'; // < 70, 70-84, >= 85
  checks: AtsCheck[];
  matchedKeywords: string[];
  missingKeywords: string[];
  version: 1;
};

export type AtsOptions = {
  /** Skills / terms to look for: target role skills, or a job's skills + JD keywords. */
  targetKeywords?: string[];
  /** Years of experience; changes the expected length (1 page under 3 years). */
  yearsExperience?: number;
};

export const ATS_READY_SCORE = 85;
