import { AI_ERROR_CODES, type AiErrorCode } from '@contracts/ai-api';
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
  if (status === 429) return 'quota_exceeded';
  if (status === 404 || status === 400) return 'bad_request';
  if (status === 502 || status === 503 || status === 504) return 'ai_unavailable';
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

const NOT_CHARGED = 'This didn’t use up a free match.';

/** Plain-English copy for every error the job features can hit. */
export function friendlyJobError(code: JobErrorCode): FriendlyJobError {
  switch (code) {
    case 'quota_exceeded':
      return {
        title: 'That’s today’s matches',
        message: 'You’ve used today’s 3 free job matches – they reset tomorrow. Pro gives you 50 a day.',
        action: 'dismiss',
      };
    case 'not_a_job_posting':
      return {
        title: 'That doesn’t look like a job post',
        message: 'We couldn’t find a job posting in these screenshots. Try ones that show the job title and description.',
        action: 'pick_other',
      };
    case 'unreadable':
      return {
        title: 'We couldn’t read that',
        message: `The screenshot may be blurry, cut off or in a format we can’t open. Try a clearer screenshot. ${NOT_CHARGED}`,
        action: 'pick_other',
      };
    case 'payload_too_large':
    case 'image_too_large':
      return {
        title: 'That image is too big',
        message: 'Try a regular screenshot instead of a photo or a very long scrolling capture.',
        action: 'pick_other',
      };
    case 'ai_unavailable':
      return {
        title: 'Our job reader is busy',
        message: `It’s not you – the AI is overloaded right now. Please try again in a minute. ${NOT_CHARGED}`,
        action: 'retry',
      };
    case 'network':
      return { title: 'You seem to be offline', message: 'Check your connection and try again.', action: 'retry' };
    case 'unauthorized':
      return { title: 'Please sign in again', message: 'Your session expired. Sign in and try once more.', action: 'sign_in' };
    case 'bad_request':
      return { title: 'Something didn’t look right', message: 'Please pick your screenshots again and retry.', action: 'pick_other' };
    case 'not_configured':
      return { title: 'Not connected yet', message: 'The app isn’t connected to its server yet. Please try again later.', action: 'dismiss' };
    case 'cancelled':
      return { title: 'Cancelled', message: 'No problem. Pick screenshots whenever you’re ready.', action: 'dismiss' };
    case 'internal_error':
    default:
      return { title: 'Something went wrong', message: `That’s on us. Please try again. ${NOT_CHARGED}`, action: 'retry' };
  }
}
