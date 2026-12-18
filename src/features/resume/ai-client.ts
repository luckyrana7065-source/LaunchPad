import {
  AI_ERROR_CODES,
  ResumeAiRequestSchema,
  type AiErrorCode,
  type ResumeAiRequest,
  type RewriteBulletsResponse,
  type StructureResponse,
  type WriteSummaryResponse,
} from '@contracts/ai-api.ts';
import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
import { isNetworkError } from '@/lib/errors';
import { assertConfigured } from '@/lib/supabase';
import { invokeFunction } from '@/lib/functions';
import { normalizeContent } from './content';

/** Typed client for the resume-ai Edge Function. Every failure becomes an AiError with friendly copy. */

export type AiClientErrorCode = AiErrorCode | 'network' | 'timeout';

export const AI_ERROR_MESSAGES: Record<AiClientErrorCode, string> = {
  unauthorized: 'Your session has expired. Please sign in again.',
  bad_request: 'We couldn’t use that. Please check what you entered and try again.',
  payload_too_large: 'That’s too big for us to read. Please use a PDF under 4 MB, or shorter notes.',
  quota_exceeded:
    'You’ve used today’s free AI credits for this. They reset tomorrow, and Pro raises the limit. You can keep editing by hand meanwhile.',
  not_a_job_posting: 'That doesn’t look like a job posting. Please try a different one.',
  unreadable:
    'We couldn’t read that file. If it’s a scanned or image-only PDF, try “I don’t have a résumé” and type your details instead.',
  ai_unavailable: 'Our AI helper is very busy right now. Please try again in a minute.',
  internal_error: 'Something went wrong on our side. Please try again.',
  network: 'You seem to be offline. Check your connection and try again.',
  timeout: 'That took too long. Please check your connection and try again.',
};

const RETRYABLE: ReadonlySet<AiClientErrorCode> = new Set(['ai_unavailable', 'internal_error', 'network', 'timeout']);

export class AiError extends Error {
  readonly code: AiClientErrorCode;
  readonly retryable: boolean;
  readonly errorId?: string;
  constructor(code: AiClientErrorCode, errorId?: string) {
    super(AI_ERROR_MESSAGES[code]);
    this.name = 'AiError';
    this.code = code;
    this.retryable = RETRYABLE.has(code);
    this.errorId = errorId;
  }
}

export function isAiErrorCode(v: unknown): v is AiErrorCode {
  return typeof v === 'string' && (AI_ERROR_CODES as readonly string[]).includes(v);
}

function codeFromStatus(status: number | undefined): AiClientErrorCode {
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 413) return 'payload_too_large';
  if (status === 429) return 'quota_exceeded';
  if (status === 400 || status === 422) return 'bad_request';
  if (status === 502 || status === 503 || status === 504) return 'ai_unavailable';
  return 'internal_error';
}

type ResponseLike = { status?: number; json?: () => Promise<unknown>; clone?: () => ResponseLike };

/**
 * Turns whatever supabase.functions.invoke returned as `error` into an AiError.
 * For non-2xx responses, `error.context` is the fetch Response whose JSON body is
 * `{ error: AiErrorCode, error_id? }`.
 */
export async function toAiError(error: unknown): Promise<AiError> {
  if (error instanceof AiError) return error;
  const e = error as { name?: string; context?: unknown; message?: string } | null;
  if (e?.name === 'AbortError' || e?.name === 'TimeoutError') return new AiError('timeout');
  if (e?.name === 'FunctionsFetchError' || isNetworkError(error)) {
    const ctx = e?.context as { name?: string } | undefined;
    return new AiError(ctx?.name === 'AbortError' || ctx?.name === 'TimeoutError' ? 'timeout' : 'network');
  }
  if (e?.name === 'FunctionsRelayError') return new AiError('ai_unavailable');
  if (e?.name === 'FunctionsHttpError') {
    const res = e.context as ResponseLike | undefined;
    let body: unknown = null;
    try {
      const readable = typeof res?.clone === 'function' ? res.clone() : res;
      body = typeof readable?.json === 'function' ? await readable.json() : null;
    } catch {
      body = null;
    }
    const b = body as { error?: unknown; error_id?: unknown } | null;
    const errorId = typeof b?.error_id === 'string' ? b.error_id : undefined;
    if (isAiErrorCode(b?.error)) return new AiError(b.error, errorId);
    return new AiError(codeFromStatus(res?.status), errorId);
  }
  return new AiError('internal_error');
}

/** Long enough for a slow model on a full résumé PDF, short enough not to hang forever. */
const TIMEOUT_MS = 90_000;

async function invoke<T>(body: ResumeAiRequest): Promise<T> {
  assertConfigured();
  if (!ResumeAiRequestSchema.safeParse(body).success) throw new AiError('bad_request');
  let result: { data: unknown; error: unknown };
  try {
    result = await invokeFunction('resume-ai', { body, timeout: TIMEOUT_MS });
  } catch (err) {
    throw await toAiError(err);
  }
  if (result.error) throw await toAiError(result.error);
  if (result.data === null || typeof result.data !== 'object') throw new AiError('internal_error');
  return result.data as T;
}

function strings(v: unknown, max: number, maxLen: number): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max).map((s) => s.slice(0, maxLen)) : [];
}

export async function structureResume(
  source: { kind: 'rough'; text: string } | { kind: 'pdf'; base64: string },
  targetRoleTitle?: string,
): Promise<StructureResponse> {
  const data = await invoke<Partial<StructureResponse>>({
    action: 'structure',
    source,
    ...(targetRoleTitle ? { targetRoleTitle: targetRoleTitle.slice(0, 120) } : {}),
  });
  if (!data.resume || typeof data.resume !== 'object') throw new AiError('internal_error');
  return { resume: normalizeContent(data.resume), warnings: strings(data.warnings, 20, 300) };
}

export type RewriteContext = { title: string; company?: string; targetRoleTitle?: string; jobKeywords?: string[] };

/** Bullets shorter than 3 characters are skipped (the server rejects them); the caller keeps their indexes. */
export async function rewriteBullets(bullets: string[], context: RewriteContext): Promise<RewriteBulletsResponse> {
  const data = await invoke<Partial<RewriteBulletsResponse>>({
    action: 'rewrite_bullets',
    bullets: bullets.map((b) => b.trim().slice(0, 300)),
    context: {
      title: context.title.slice(0, 120),
      ...(context.company ? { company: context.company.slice(0, 120) } : {}),
      ...(context.targetRoleTitle ? { targetRoleTitle: context.targetRoleTitle.slice(0, 120) } : {}),
      ...(context.jobKeywords?.length ? { jobKeywords: context.jobKeywords.slice(0, 30).map((k) => k.slice(0, 60)) } : {}),
    },
  });
  const list = Array.isArray(data.bullets) ? data.bullets : [];
  return {
    bullets: list
      .filter((b): b is RewriteBulletsResponse['bullets'][number] => !!b && typeof b.improved === 'string' && typeof b.original === 'string')
      .map((b) => ({ original: b.original, improved: b.improved.slice(0, LIMITS.bullet), why: typeof b.why === 'string' ? b.why : '' })),
  };
}

export async function writeSummary(
  resume: ResumeContent,
  opts: { targetRoleTitle?: string; jobKeywords?: string[] } = {},
): Promise<WriteSummaryResponse> {
  const data = await invoke<Partial<WriteSummaryResponse>>({
    action: 'write_summary',
    resume,
    ...(opts.targetRoleTitle ? { targetRoleTitle: opts.targetRoleTitle.slice(0, 120) } : {}),
    ...(opts.jobKeywords?.length ? { jobKeywords: opts.jobKeywords.slice(0, 30).map((k) => k.slice(0, 60)) } : {}),
  });
  if (typeof data.summary !== 'string' || !data.summary.trim()) throw new AiError('internal_error');
  return { summary: data.summary.trim().slice(0, LIMITS.summary) };
}

/** Friendly message for anything an AI call can throw. */
export function aiErrorMessage(err: unknown): string {
  return err instanceof AiError ? err.message : AI_ERROR_MESSAGES.internal_error;
}
