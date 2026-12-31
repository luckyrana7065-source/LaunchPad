import { FEEDBACK_EXAMPLE_RETENTION_DAYS } from '@contracts/retention.ts';

/**
 * Who runs Aspirole, as the privacy notice and terms say it (legal text is the owner's
 * decision). For now Aspirole is run by its founder as an individual, not a registered
 * company (owner, 2026-12-25). When a company is registered, change `operator` and
 * `operatorNote`, add its registered address, and bump POLICY_VERSION (version.ts).
 */
export const LEGAL_ENTITY = {
  /** Reads after "run by": "Aspirole is run by its founder, as an individual". */
  operator: 'its founder, as an individual',
  operatorNote: 'Aspirole is not yet a registered company; when it becomes one, we’ll update this document and tell you.',
  officer: 'the founder of Aspirole',
  email: 'luckyrana@naukriswitch.com',
  city: 'India',
  region: 'Mumbai, India',
  backupDays: '30',
  replyDays: '30',
  /** Matches the database default for shared AI examples. */
  exampleDays: String(FEEDBACK_EXAMPLE_RETENTION_DAYS),
  updated: '30 December 2026',
} as const;

/** True while any detail above is still a [placeholder]. */
export const LEGAL_PLACEHOLDERS_LEFT = Object.values(LEGAL_ENTITY).some((v) => v.startsWith('['));
