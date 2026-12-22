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

/** Friendly text for a failed call. `context` picks the right words for the quota code. */
export function interviewErrorMessage(err: unknown, context: 'start' | 'feedback' | 'other' = 'other'): string {
  const code = err instanceof InterviewError ? err.code : 'internal_error';
  switch (code) {
    case 'quota_exceeded':
      return i18n.t(context === 'start' ? 'interview:errors.weekly' : context === 'feedback' ? 'interview:errors.tries' : 'interview:errors.quota');
    case 'ai_unavailable':
      return i18n.t('interview:errors.aiUnavailable');
    case 'network':
      return i18n.t('interview:errors.network');
    default:
      return i18n.t('interview:errors.generic');
  }
}
