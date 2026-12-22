import {
  AI_ERROR_CODES,
  ResumeAiRequestSchema,
  SUMMARY_STREAM_CONTENT_TYPE,
  type AiErrorCode,
  type ResumeAiRequest,
  type RewriteBulletsResponse,
  type StructureResponse,
  TAILOR_MAX_BULLETS,
  type TailorChange,
  type TailorResponse,
  type WriteSummaryResponse,
} from '@contracts/ai-api.ts';
import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
import { i18n } from '@/i18n';
import { isNetworkError } from '@/lib/errors';
import { parseMeta } from '@/features/ai-feedback/api';
import { assertConfigured } from '@/lib/supabase';
import { fetchFunction, invokeFunction, type StreamedResponse } from '@/lib/functions';
import { createSseParser } from '@/lib/sse';
import { normalizeContent } from './content';

/** Typed client for the resume-ai Edge Function. Every failure becomes an AiError with friendly copy. */

export type AiClientErrorCode = AiErrorCode | 'network' | 'timeout';

/** Friendly copy for an AI error code, in the current language (resume:ai.errors.<code>). */
export function aiErrorText(code: AiClientErrorCode): string {
  return i18n.t(`resume:ai.errors.${code}`);
}

const RETRYABLE: ReadonlySet<AiClientErrorCode> = new Set(['ai_unavailable', 'internal_error', 'network', 'timeout']);

export class AiError extends Error {
  readonly code: AiClientErrorCode;
  readonly retryable: boolean;
  readonly errorId?: string;
  constructor(code: AiClientErrorCode, errorId?: string) {
    super(aiErrorText(code));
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
  return { resume: normalizeContent(data.resume), warnings: strings(data.warnings, 20, 300), meta: parseMeta(data.meta) };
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
    meta: parseMeta(data.meta),
  };
}

export type SummaryOptions = { targetRoleTitle?: string; jobKeywords?: string[] };

function summaryRequest(resume: ResumeContent, opts: SummaryOptions) {
  return {
    action: 'write_summary' as const,
    resume,
    ...(opts.targetRoleTitle ? { targetRoleTitle: opts.targetRoleTitle.slice(0, 120) } : {}),
    ...(opts.jobKeywords?.length ? { jobKeywords: opts.jobKeywords.slice(0, 30).map((k) => k.slice(0, 60)) } : {}),
  };
}

function summaryResult(data: Partial<WriteSummaryResponse>): WriteSummaryResponse {
  if (typeof data.summary !== 'string' || !data.summary.trim()) throw new AiError('internal_error');
  return { summary: data.summary.trim().slice(0, LIMITS.summary), meta: parseMeta(data.meta) };
}

export async function writeSummary(resume: ResumeContent, opts: SummaryOptions = {}): Promise<WriteSummaryResponse> {
  return summaryResult(await invoke<Partial<WriteSummaryResponse>>(summaryRequest(resume, opts)));
}

/** Thrown by writeSummaryStream when its signal was aborted (the Stop button). Not an error to show. */
export class AiCancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'AiCancelled';
  }
}

/** What writeSummaryStream calls; tests pass fakes. */
export type SummaryStreamDeps = { fetchFunction: typeof fetchFunction; writeSummary: typeof writeSummary; timeoutMs: number };
const STREAM_DEPS: SummaryStreamDeps = { fetchFunction, writeSummary, timeoutMs: TIMEOUT_MS };

/**
 * "Write it for me" with the summary appearing as it is written. Calls onDelta with the whole
 * text so far after each piece, and resolves with the final, cleaned summary (which can differ
 * slightly from the streamed text) and its meta, like writeSummary.
 *
 * - Fails before any byte arrives (offline, no streaming fetch): falls back to writeSummary.
 * - A server that doesn't stream yet answers JSON: used as is, with no second call.
 * - HTTP errors, `error` events and timeouts become the same AiError codes as writeSummary.
 * - Aborting `signal` stops the request (and the model on the server) and rejects with AiCancelled.
 */
export async function writeSummaryStream(
  resume: ResumeContent,
  opts: SummaryOptions,
  onDelta: (textSoFar: string) => void,
  { signal, deps = STREAM_DEPS }: { signal?: AbortSignal; deps?: SummaryStreamDeps } = {},
): Promise<WriteSummaryResponse> {
  assertConfigured();
  const body = { ...summaryRequest(resume, opts), stream: true };
  if (!ResumeAiRequestSchema.safeParse(body).success) throw new AiError('bad_request');
  if (signal?.aborted) throw new AiCancelled();

  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, deps.timeoutMs);
  const onAbort = () => ctl.abort();
  signal?.addEventListener('abort', onAbort);
  /** Why the request stopped, if we stopped it; null for a real failure. */
  const stopped = (): AiError | AiCancelled | null => (signal?.aborted ? new AiCancelled() : timedOut ? new AiError('timeout') : null);

  try {
    let res: StreamedResponse;
    try {
      res = await deps.fetchFunction('resume-ai', body, { signal: ctl.signal });
    } catch {
      const why = stopped();
      if (why) throw why;
      // Nothing arrived (offline, or no streaming fetch here): the one-shot call, with its own timeout.
      clearTimeout(timer);
      return await deps.writeSummary(resume, opts);
    }

    const type = res.headers.get('content-type') ?? '';
    if (!res.ok) throw await toAiError({ name: 'FunctionsHttpError', context: res });
    if (!type.startsWith(SUMMARY_STREAM_CONTENT_TYPE)) {
      // An older server ignores `stream` and answers one JSON body.
      let data: unknown;
      try {
        data = await res.json();
      } catch (err) {
        throw stopped() ?? (await toAiError(err));
      }
      if (data === null || typeof data !== 'object') throw new AiError('internal_error');
      return summaryResult(data as Partial<WriteSummaryResponse>);
    }
    return await readSummaryStream(res, onDelta, stopped);
  } catch (err) {
    throw stopped() ?? (err instanceof AiError ? err : await toAiError(err));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    ctl.abort(); // releases the connection if we stopped reading early
  }
}

async function readSummaryStream(
  res: StreamedResponse,
  onDelta: (textSoFar: string) => void,
  stopped: () => AiError | AiCancelled | null,
): Promise<WriteSummaryResponse> {
  let meta: WriteSummaryResponse['meta'];
  let text = '';
  let result: WriteSummaryResponse | null = null;
  let failure: AiError | null = null;

  const parser = createSseParser((e) => {
    if (result || failure) return;
    let data: unknown;
    try {
      data = JSON.parse(e.data);
    } catch {
      return; // a malformed event is skipped, not fatal
    }
    const d = data as { text?: unknown; summary?: unknown; error?: unknown; error_id?: unknown };
    if (e.event === 'meta') meta = parseMeta(data);
    else if (e.event === 'delta' && typeof d.text === 'string' && d.text) {
      text += d.text;
      onDelta(text.slice(0, LIMITS.summary));
    } else if (e.event === 'done') result = summaryResult({ summary: typeof d.summary === 'string' ? d.summary : '', meta });
    else if (e.event === 'error') failure = new AiError(isAiErrorCode(d.error) ? d.error : 'ai_unavailable', typeof d.error_id === 'string' ? d.error_id : undefined);
  });

  const reader = res.body?.getReader();
  if (!reader) {
    // No readable body here: the answer still comes, all at once.
    parser.push(await res.text());
  } else {
    const decoder = new TextDecoder();
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch {
        throw stopped() ?? new AiError('network'); // the connection dropped mid-answer
      }
      const { done, value } = chunk;
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
      if (result || failure) {
        reader.cancel().catch(() => {});
        break;
      }
    }
    parser.push(decoder.decode());
  }
  parser.end();

  const why = stopped();
  if (why) throw why;
  if (failure) throw failure;
  if (!result) throw new AiError(text ? 'network' : 'ai_unavailable'); // the stream ended without an answer
  return result;
}

/** Friendly message for anything an AI call can throw. */
export function aiErrorMessage(err: unknown): string {
  return err instanceof AiError ? err.message : aiErrorText('internal_error');
}

export type TailorJobInput = { title: string; company?: string | null; requiredSkills: string[]; preferredSkills: string[]; keywords: string[] };

const clip = (xs: string[], max: number) => xs.map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, max);

function isChange(v: unknown): v is TailorChange {
  const c = v as Partial<TailorChange> | null;
  if (!c || typeof c.improved !== 'string' || typeof c.original !== 'string' || typeof c.why !== 'string') return false;
  if (c.kind === 'summary') return true;
  const b = c as Partial<Extract<TailorChange, { kind: 'bullet' }>>;
  return c.kind === 'bullet' && (b.section === 'experience' || b.section === 'projects') && Number.isInteger(b.item) && Number.isInteger(b.bullet);
}

/** One call: a summary and up to TAILOR_MAX_BULLETS bullets rewritten for the job. Nothing is changed until the person accepts. */
export async function tailorResume(resume: ResumeContent, job: TailorJobInput): Promise<TailorResponse> {
  const data = await invoke<Partial<TailorResponse>>({
    action: 'tailor',
    resume,
    job: {
      title: job.title.trim().slice(0, 160) || 'Job',
      ...(job.company?.trim() ? { company: job.company.trim().slice(0, 160) } : {}),
      requiredSkills: clip(job.requiredSkills, 40),
      preferredSkills: clip(job.preferredSkills, 40),
      keywords: clip(job.keywords, 30),
    },
  });
  const changes = (Array.isArray(data.changes) ? data.changes : []).filter(isChange);
  const summaries = changes.filter((c) => c.kind === 'summary').slice(0, 1);
  const bullets = changes.filter((c) => c.kind === 'bullet').slice(0, TAILOR_MAX_BULLETS);
  return {
    changes: [...summaries, ...bullets].map((c) => ({ ...c, improved: c.improved.slice(0, c.kind === 'summary' ? LIMITS.summary : LIMITS.bullet) })),
    removed: typeof data.removed === 'number' && data.removed > 0 ? Math.floor(data.removed) : 0,
    meta: parseMeta(data.meta),
  };
}
