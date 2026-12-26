import { AI_ERROR_CODES, type AiErrorCode } from '@contracts/ai-api';
import { i18n } from '@/i18n';
import { isNetworkError } from '@/lib/errors';

/** Server codes plus the ones the app raises itself. */
export type JobErrorCode = AiErrorCode | 'network' | 'not_configured' | 'image_too_large' | 'cancelled';

export class JobError extends Error {
  constructor(public code: JobErrorCode) {
    super(code);
    this.name = 'JobError';
  }
}

const isAiCode = (v: unknown): v is AiErrorCode => typeof v === 'string' && (AI_ERROR_CODES as readonly string[]).includes(v);

function fromStatus(status: number): JobErrorCode {
  if (status === 401) return 'unauthorized';
  if (status === 413) return 'payload_too_large';
  if (status === 404 || status === 400) return 'bad_request';
  // 429 without our own body is a gateway that is too busy, not one of our daily limits.
  if (status === 429 || status === 502 || status === 503 || status === 504) return 'ai_unavailable';
  return 'internal_error';
}

/**
 * Turns a supabase.functions.invoke error into a code. A non-2xx response
 * arrives as FunctionsHttpError whose `context` is the Response, with our
 * `{ error }` body; fetch failures and relay errors have no useful body.
 */
export async function readFunctionError(error: unknown): Promise<JobErrorCode> {
  if (error instanceof JobError) return error.code;
  const e = error as { name?: string; context?: unknown } | null;
  if (e?.name === 'AbortError') return 'cancelled';
  if ((error as { code?: string } | null)?.code === 'not_configured') return 'not_configured';
  if (e?.name === 'FunctionsFetchError' || isNetworkError(error)) return 'network';

  const res = e?.context as { status?: number; json?: () => Promise<unknown>; clone?: () => { json: () => Promise<unknown> } } | undefined;
  if (res && typeof res.status === 'number') {
    try {
      const body = (await (res.clone ? res.clone().json() : res.json?.())) as { error?: unknown } | undefined;
      if (isAiCode(body?.error)) return body.error;
    } catch {
      // Not JSON (e.g. a gateway error page): fall back to the status.
    }
    return fromStatus(res.status);
  }
  if (e?.name === 'FunctionsRelayError') return 'ai_unavailable';
  return 'internal_error';
}

export type FriendlyJobError = {
  title: string;
  message: string;
  /** What the main button should offer. */
  action: 'retry' | 'pick_other' | 'dismiss' | 'sign_in';
};

type ErrorCopyKey = 'quota' | 'monthlyCap' | 'notAJob' | 'unreadable' | 'tooLarge' | 'aiUnavailable' | 'network' | 'unauthorized' | 'badRequest' | 'notConfigured' | 'cancelled' | 'internal' | 'notAJobText' | 'unreadableText' | 'textUnsupported';

function copy(key: ErrorCopyKey, action: FriendlyJobError['action']): FriendlyJobError {
  return { title: i18n.t(`jobs:errors.${key}.title`), message: i18n.t(`jobs:errors.${key}.message`), action };
}

/** Plain-language copy (in the current language) for every error the job features can hit. */
export function friendlyJobError(code: JobErrorCode, source: 'screenshots' | 'text' = 'screenshots'): FriendlyJobError {
  if (source === 'text') {
    if (code === 'not_a_job_posting') return copy('notAJobText', 'pick_other');
    if (code === 'unreadable') return copy('unreadableText', 'pick_other');
    // The app checks the text before sending it, so a refusal is a server that only reads screenshots yet.
    if (code === 'bad_request') return copy('textUnsupported', 'pick_other');
  }
  switch (code) {
    case 'quota_exceeded':
      return copy('quota', 'dismiss');
    case 'monthly_cap':
      return copy('monthlyCap', 'dismiss');
    case 'not_a_job_posting':
      return copy('notAJob', 'pick_other');
    case 'unreadable':
      return copy('unreadable', 'pick_other');
    case 'payload_too_large':
    case 'image_too_large':
      return copy('tooLarge', 'pick_other');
    case 'ai_unavailable':
      return copy('aiUnavailable', 'retry');
    case 'network':
      return copy('network', 'retry');
    case 'unauthorized':
      return copy('unauthorized', 'sign_in');
    case 'bad_request':
      return copy('badRequest', 'pick_other');
    case 'not_configured':
      return copy('notConfigured', 'dismiss');
    case 'cancelled':
      return copy('cancelled', 'dismiss');
    case 'internal_error':
    default:
      return copy('internal', 'retry');
  }
}
