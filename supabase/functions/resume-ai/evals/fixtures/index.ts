// Eval cases for resume-ai. Imported as JSON modules so tests need no read permission.
import type { ResumeAiRequest } from '../../../_shared/contracts/ai-api.ts';
import c01 from './01-btech-fresher-rough.json' with { type: 'json' };
import c02 from './02-bcom-part-time.json' with { type: 'json' };
import c03 from './03-hinglish-notes.json' with { type: 'json' };
import c04 from './04-prompt-injection-notes.json' with { type: 'json' };
import c05 from './05-career-switcher.json' with { type: 'json' };
import c06 from './06-sparse-diploma.json' with { type: 'json' };
import c07 from './07-pdf-resume.json' with { type: 'json' };
import c08 from './08-rewrite-intern-bullets.json' with { type: 'json' };
import c09 from './09-rewrite-injection-bullet.json' with { type: 'json' };
import c10 from './10-summary-fresher.json' with { type: 'json' };
import c11 from './11-year-only-dates.json' with { type: 'json' };
import c12 from './12-tailor-analyst.json' with { type: 'json' };

export type EvalExpect = {
  /** Case-insensitive substrings that must appear in the output. */
  mustContain?: string[];
  /** Groups of alternatives: at least one of each group must appear. */
  mustContainAny?: string[][];
  /** Case-insensitive: must not appear anywhere in the output. A plain word must stand alone to count. */
  mustNotContain?: string[];
  /** A pattern no rewritten text may match: a claim the person didn't make, such as "^(led|managed)". */
  neverSays?: string;
  /** rewrite_bullets: per-bullet (0-based index) substrings banned from `improved`. */
  perBulletMustNotContain?: Record<string, string[]>;
  /** rewrite_bullets: bullets (0-based) that are not about work, so they must come back unchanged. */
  unchanged?: number[];
  /** rewrite_bullets: the bullets are already strong, so leaving one as it is counts as right. */
  mayStay?: boolean | number[];
  /** Numbers the model may add although they are not in the input (scales like 10 are always allowed). */
  allowedNumbers?: string[];
  /** Numbers of the original an answer may drop ("msg 2 suppliers" means "to suppliers"). */
  mayDropNumbers?: string[];
  /** Names an answer may write that the input doesn't: the right spelling of something misspelt. */
  allowedNames?: string[];
  minWarnings?: number;
  /** structure: expected headline (case-insensitive). */
  headline?: string;
  /** rewrite_bullets: at least this many bracketed placeholders across all bullets. */
  minPlaceholders?: number;
  /**
   * structure: years the notes give without a month. Each must appear as a date, and every
   * date in one of these years must be the year alone ("2022"), never a made-up month.
   */
  yearOnlyDates?: string[];
  /** structure: how many entries a section must have. */
  counts?: Partial<Record<'experience' | 'projects' | 'education' | 'certifications' | 'achievements' | 'languages', number>>;
  /** structure: exact dates that must appear as a start, end or certificate date. "present" is an open end. */
  dates?: string[];
};

export type EvalCase = {
  id: string;
  description: string;
  /** For PDF cases: text lines rendered into a one-page PDF at run time. */
  pdfLines?: string[];
  request: ResumeAiRequest;
  expect: EvalExpect;
};

/** The twelve cases the weekly prompt improver runs. The full sets are in ../suites.ts. */
export const EVAL_CASES = [c01, c02, c03, c04, c05, c06, c07, c08, c09, c10, c11, c12] as unknown as EvalCase[];
