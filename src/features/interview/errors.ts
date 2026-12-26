import { i18n } from '@/i18n';
import { readFunctionError, type JobErrorCode } from '@/features/jobs/errors';

export type InterviewErrorCode = JobErrorCode;

export class InterviewError extends Error {
  constructor(public code: InterviewErrorCode) {
    super(code);
    this.name = 'InterviewError';
  }
}

export async function toInterviewError(err: unknown): Promise<InterviewError> {
  if (err instanceof InterviewError) return err;
  return new InterviewError(await readFunctionError(err));
}

/**
 * Friendly text for a failed call. `context` picks the right words for the quota code: a round
 * ('start'), the question's last try ('feedback'), or the month's answer checks ('answers').
 */
export function interviewErrorMessage(err: unknown, context: 'start' | 'feedback' | 'answers' | 'other' = 'other'): string {
  const code = err instanceof InterviewError ? err.code : 'internal_error';
  switch (code) {
    case 'quota_exceeded':
      return i18n.t(
        context === 'start' ? 'interview:errors.rounds' : context === 'feedback' ? 'interview:errors.tries' : context === 'answers' ? 'interview:errors.answers' : 'interview:errors.quota',
      );
    case 'monthly_cap':
      return i18n.t('interview:errors.monthlyCap');
    case 'ai_unavailable':
      return i18n.t('interview:errors.aiUnavailable');
    case 'network':
      return i18n.t('interview:errors.network');
    default:
      return i18n.t('interview:errors.generic');
  }
}
