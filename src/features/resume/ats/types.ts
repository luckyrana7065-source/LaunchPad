// ATS report contract. Implemented by workstream F (score.ts, ats-panel.tsx);
// used by the résumé editor (workstream E) and the job screens (workstream H).

/** A text field that can hold an AI placeholder such as "[number]". */
export type AtsTextField =
  | { section: 'summary' }
  | { section: 'experience' | 'projects'; index: number; bullet: number }
  | { section: 'achievements'; index: number };

/** The profile sites the "add a link" fix offers. */
export type AtsLinkKind = 'linkedin' | 'github';

/**
 * What the user can tap to fix a failing check: pure data, no callbacks. The ATS
 * panel maps each kind to an action (fixes.ts `fixActionKind`); the editor carries
 * it out. Nothing is ever added to the résumé without the user tapping.
 */
export type AtsFixAction =
  /** Open that section on the Edit tab. */
  | { kind: 'edit_section'; section: 'contact' | 'headline' | 'summary' | 'experience' | 'projects' | 'education' | 'skills' }
  /** Open the role/project and start AI Improve for its bullets. */
  | { kind: 'rewrite_bullets'; section: 'experience' | 'projects'; index: number }
  /** Open the summary and start "Write it for me". */
  | { kind: 'write_summary' }
  /** One keyword: ask which skills group, then add it. Several: open Skills with them suggested. */
  | { kind: 'add_keywords'; keywords: string[] }
  /** Jump to the field, focused, with the placeholder selected (`start`..`end` in that field's text). */
  | { kind: 'fill_placeholder'; field: AtsTextField; placeholder: string; start: number; end: number }
  /** Inline input that adds a profile link to contact.links. `suggested` is the site offered first. */
  | { kind: 'add_link'; suggested: AtsLinkKind };

/** A change the ATS panel asks the editor to make after the user tapped (and chose) it. */
export type AtsEdit =
  | { kind: 'add_skill'; keyword: string; group: number }
  | { kind: 'add_skill_group'; keyword: string; label: string }
  | { kind: 'add_link'; label: string; url: string };

/** A placeholder the AI left for the user to fill, e.g. "[number]" in a bullet. Not scored on its own. */
export type AtsGap = {
  placeholder: string;
  /** The text around it, clipped, so the user knows which line it is. */
  context: string;
  fix: Extract<AtsFixAction, { kind: 'fill_placeholder' }>;
};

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
  /** Placeholders left to fill, in reading order (summary, roles, projects, achievements). */
  gaps: AtsGap[];
  version: 1;
};

export type AtsOptions = {
  /** Skills / terms to look for: target role skills, or a job's skills + JD keywords. */
  targetKeywords?: string[];
  /** Years of experience; changes the expected length (1 page under 3 years). */
  yearsExperience?: number;
};

export const ATS_READY_SCORE = 85;
