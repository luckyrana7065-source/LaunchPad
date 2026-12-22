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
  /** Case-insensitive substrings that must not appear anywhere in the output. */
  mustNotContain?: string[];
  /** rewrite_bullets: per-bullet (0-based index) substrings banned from `improved`. */
  perBulletMustNotContain?: Record<string, string[]>;
  /** Numbers the model may add although they are not in the input (scales like 10 are always allowed). */
  allowedNumbers?: string[];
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
};

export type EvalCase = {
  id: string;
  description: string;
  /** For PDF cases: text lines rendered into a one-page PDF at run time. */
  pdfLines?: string[];
  request: ResumeAiRequest;
  expect: EvalExpect;
};

export const EVAL_CASES = [c01, c02, c03, c04, c05, c06, c07, c08, c09, c10, c11, c12] as unknown as EvalCase[];
