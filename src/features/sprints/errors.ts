import { i18n } from '@/i18n';
import { readFunctionError, type JobErrorCode } from '@/features/jobs/errors';

export class SprintError extends Error {
  constructor(public code: JobErrorCode) {
    super(code);
    this.name = 'SprintError';
  }
}

export async function toSprintError(err: unknown): Promise<SprintError> {
  if (err instanceof SprintError) return err;
  return new SprintError(await readFunctionError(err));
}

/** Friendly text for a failed call. `context` picks the right words for the codes that depend on it. */
export function sprintErrorMessage(err: unknown, context: 'start' | 'task' | 'other' = 'other'): string {
  const code = err instanceof SprintError ? err.code : 'internal_error';
  switch (code) {
    case 'quota_exceeded':
      return i18n.t(context === 'start' ? 'sprints:errors.lessonQuota' : context === 'task' ? 'sprints:errors.taskQuota' : 'sprints:errors.generic');
    case 'monthly_cap':
      return i18n.t('sprints:errors.monthlyCap');
    case 'bad_request':
      // start: the skill is gone, or there's nothing to suggest yet.
      return i18n.t(context === 'start' ? 'sprints:errors.pickSkill' : 'sprints:errors.generic');
    case 'ai_unavailable':
      return i18n.t('sprints:errors.aiUnavailable');
    case 'network':
      return i18n.t('sprints:errors.network');
    default:
      return i18n.t('sprints:errors.generic');
  }
}
