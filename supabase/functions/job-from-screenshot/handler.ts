// POST { images: [{ mediaType, base64 }], resumeId? } → JobFromScreenshotResponse
//
// Reads 1-3 screenshots of one job posting with Claude vision, saves the job
// (de-duplicated by fingerprint, private to linked users), links it to the
// caller with a Job Fit score, and returns both. The screenshots exist only in
// this request's memory; they are never stored or logged.
import {
  type AiFeature,
  JobFromScreenshotRequestSchema,
  type JobFromScreenshotResponse,
} from '../_shared/contracts/ai-api.ts';
import { ExtractedJobSchema, type JobSummary } from '../_shared/contracts/job.ts';
import { claudeJson, type ClaudeContent, imageBlock, newAiMeta, textBlock } from '../_shared/claude.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { loadCandidate, scoreAndLink } from './candidate.ts';
import { jobFingerprint } from './fingerprint.ts';
import { checkImages, MAX_BODY_BYTES, type UploadedImage } from './images.ts';
import { normalizeJob } from './normalize.ts';
import { EXTRACTION_SYSTEM_PROMPT, extractionInstruction } from './prompts.ts';
import type { JobInsert, Store } from './store.ts';

export const FEATURE: AiFeature = 'job_screenshot';
/** A long posting transcribed in full fits comfortably; truncation is reported as unreadable. */
export const EXTRACTION_MAX_TOKENS = 12000;
/** Call settings shared by the Edge Function and its evals. */
export const EXTRACTION_CALL = { maxTokens: EXTRACTION_MAX_TOKENS, effort: 'low' as const, feature: FEATURE };

/** The images in reading order, then the instruction. `today` is YYYY-MM-DD. */
export function extractionContent(images: UploadedImage[], today: string): ClaudeContent {
  return [...images.map((img) => imageBlock(img.mediaType, img.base64)), textBlock(extractionInstruction(images.length, today))];
}

export type LogEntry = Record<string, string | number | boolean | null>;

export type HandlerDeps = {
  /** Verifies the bearer token; returns the user id or throws HttpError 401. */
  authenticate: (req: Request) => Promise<string>;
  store: Store;
  now?: () => Date;
  /** Structured log sink. Entries carry only sizes, counts and status codes. */
  log?: (entry: LogEntry) => void;
};

const defaultLog = (entry: LogEntry) => console.log(JSON.stringify(entry));

export function createHandler(deps: HandlerDeps): (req: Request) => Promise<Response> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? defaultLog;

  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'bad_request' }, 405);

    const started = Date.now();
    const entry: LogEntry = { fn: 'job-from-screenshot', status: 0 };
    let response: Response;
    try {
      response = await run(req, entry);
    } catch (err) {
      response = errorResponse(err);
      if (err instanceof HttpError) entry.error = err.code;
    }
    entry.status = response.status;
    entry.ms = Date.now() - started;
    log(entry);
    return response;
  };

  async function run(req: Request, entry: LogEntry): Promise<Response> {
    // Authenticate before reading a multi-megabyte body.
    const userId = await deps.authenticate(req);
    const body = await readJsonBody(req, MAX_BODY_BYTES);
    const parsed = JobFromScreenshotRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, 'bad_request');
    const { images, resumeId } = parsed.data;
    entry.images = images.length;
    entry.bytes = checkImages(images);

    // Validate the résumé choice before spending quota or calling the model.
    const at = now();
    const candidate = await loadCandidate(deps.store, userId, resumeId, at);

    if (!(await deps.store.consume(userId, FEATURE))) throw new HttpError(429, 'quota_exceeded');

    try {
      const meta = newAiMeta(EXTRACTION_SYSTEM_PROMPT);
      const { job, duplicate } = await extractAndSave(userId, images, at, entry, meta.callId);
      const fit = await scoreAndLink(deps.store, userId, job, candidate);
      entry.duplicate = duplicate;
      entry.fit = fit ? fit.score : null;
      const result: JobFromScreenshotResponse = { job, fit, duplicate, meta };
      return json(result);
    } catch (err) {
      // The user keeps their quota unless the images simply weren't a job posting.
      if (!(err instanceof HttpError && err.code === 'not_a_job_posting')) {
        await deps.store.refund(userId, FEATURE).catch(() => {
          entry.refund_failed = true;
        });
        entry.refunded = true;
      }
      throw err;
    }
  }

  async function extractAndSave(
    userId: string,
    images: UploadedImage[],
    at: Date,
    entry: LogEntry,
    callId: string,
  ): Promise<{ job: JobSummary; duplicate: boolean }> {
    const extracted = await claudeJson({
      callId,
      system: EXTRACTION_SYSTEM_PROMPT,
      content: extractionContent(images, at.toISOString().slice(0, 10)),
      schema: ExtractedJobSchema,
      ...EXTRACTION_CALL,
      userId,
    });
    if (!extracted.isJobPosting) throw new HttpError(422, 'not_a_job_posting');

    const normalized = normalizeJob(extracted, at);
    entry.required_skills = normalized.required_skills.length;
    entry.preferred_skills = normalized.preferred_skills.length;
    entry.description_chars = normalized.description_text?.length ?? 0;
    const fingerprint = await jobFingerprint(normalized);

    if (fingerprint) {
      const existing = await deps.store.findJobByFingerprint(fingerprint);
      if (existing) return { job: existing, duplicate: true };
    }

    const row: JobInsert = {
      ...normalized,
      source: 'user_screenshot',
      status: 'active',
      is_public: false,
      fingerprint,
      submitted_by: userId,
    };
    const inserted = await deps.store.insertJob(row);
    if (inserted.kind === 'inserted') return { job: inserted.job, duplicate: false };

    // Someone else saved the same posting between our lookup and insert.
    const winner = fingerprint ? await deps.store.findJobByFingerprint(fingerprint) : null;
    if (!winner) throw new Error('job insert conflicted but no matching job was found');
    entry.insert_race = true;
    return { job: winner, duplicate: true };
  }
}
