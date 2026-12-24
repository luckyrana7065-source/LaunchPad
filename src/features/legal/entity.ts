import { FEEDBACK_EXAMPLE_RETENTION_DAYS } from '@contracts/retention.ts';

/**
 * Company details used in the privacy notice and terms. The owner fills these in before
 * launch (legal text is the owner's decision); until then the documents show the brackets.
 */
export const LEGAL_ENTITY = {
  company: '[Company legal name]',
  address: '[registered address]',
  officer: '[Grievance Officer name]',
  email: '[grievance email]',
  city: '[city]',
  region: '[hosting region]',
  backupDays: '30',
  replyDays: '30',
  /** Matches the database default for shared AI examples. */
  exampleDays: String(FEEDBACK_EXAMPLE_RETENTION_DAYS),
  updated: '20 December 2026',
} as const;

/** True while any detail above is still a [placeholder]. */
export const LEGAL_PLACEHOLDERS_LEFT = Object.values(LEGAL_ENTITY).some((v) => v.startsWith('['));
