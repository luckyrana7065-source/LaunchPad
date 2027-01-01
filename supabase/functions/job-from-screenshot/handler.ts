// POST { images: [{ mediaType, base64 }] | text, resumeId? } → JobFromScreenshotResponse
//
// Reads one job posting with Claude, from 1-3 screenshots or its pasted text,
// saves the job (private to the caller, one row per posting), links it to the
// caller with a Job Fit score, and returns both. The screenshots exist only in
// this request's memory; they are never stored or logged.
import {
  type AiFeature,
  JobFromScreenshotRequestSchema,
  type JobFromScreenshotResponse,
} from '../_shared/contracts/ai-api.ts';
import { type ExtractedJob, ExtractedJobSchema, type JobSummary } from '../_shared/contracts/job.ts';
import { claudeJson, type ClaudeContent, imageBlock, newAiMeta, textBlock, wrapUntrusted } from '../_shared/claude.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { loadCandidate, scoreAndLink } from './candidate.ts';
import { jobFingerprint, ownFingerprint } from './fingerprint.ts';
import { checkImages, MAX_BODY_BYTES, type UploadedImage } from './images.ts';
import { groundJob } from './ground.ts';
import { type NormalizedJob, normalizeJob } from './normalize.ts';
import { EXTRACTION_SYSTEM_PROMPT, EXTRACTION_TEXT_SYSTEM_PROMPT, extractionInstruction, extractionTextInstruction } from './prompts.ts';
import { withPostText } from './transcript.ts';
import { mergeReadings, samePosting } from './same-posting.ts';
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

/** The pasted posting as untrusted data, then the instruction. */
export function extractionTextContent(text: string, today: string): ClaudeContent {
  return [textBlock(wrapUntrusted('job_posting', text)), textBlock(extractionTextInstruction(today))];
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
    const { images, text, resumeId } = parsed.data;
    entry.images = images?.length ?? 0;
    entry.bytes = images ? checkImages(images) : text!.length;

    // Validate the résumé choice before spending quota or calling the model.
    const at = now();
    const candidate = await loadCandidate(deps.store, userId, resumeId, at);

    if (!(await deps.store.consume(userId, FEATURE))) throw new HttpError(429, 'quota_exceeded');

    try {
      const today = at.toISOString().slice(0, 10);
      const system = images ? EXTRACTION_SYSTEM_PROMPT : EXTRACTION_TEXT_SYSTEM_PROMPT;
      const meta = newAiMeta(system);
      const extracted = await claudeJson({
        callId: meta.callId,
        system,
        content: images ? extractionContent(images, today) : extractionTextContent(text!, today),
        schema: ExtractedJobSchema,
        ...EXTRACTION_CALL,
        userId,
      });
      // The description is the posting's own text: pasted text stands in for a copy that isn't it.
      const { job, duplicate } = await saveJob(userId, withPostText(extracted, images ? null : text!), at, entry);
      // A scan pays for the job's fit: re-checking it later is free.
      const [{ fit }] = await scoreAndLink(deps.store, userId, [job], () => candidate, { unlock: true });
      entry.duplicate = duplicate;
      entry.fit = fit ? fit.score : null;
      const result: JobFromScreenshotResponse = { job, fit, duplicate, meta };
      return json(result);
    } catch (err) {
      // The user keeps their quota unless what they sent simply wasn't a job posting.
      if (!(err instanceof HttpError && err.code === 'not_a_job_posting')) {
        await deps.store.refund(userId, FEATURE).catch(() => {
          entry.refund_failed = true;
        });
        entry.refunded = true;
      }
      throw err;
    }
  }

  async function saveJob(userId: string, extracted: ExtractedJob, at: Date, entry: LogEntry): Promise<{ job: JobSummary; duplicate: boolean }> {
    if (!extracted.isJobPosting) throw new HttpError(422, 'not_a_job_posting');

    const normalized = groundJob(normalizeJob(extracted, at));
    entry.required_skills = normalized.required_skills.length;
    entry.preferred_skills = normalized.preferred_skills.length;
    entry.description_chars = normalized.description_text?.length ?? 0;
    const posting = await jobFingerprint(normalized);
    const fingerprint = posting ? await ownFingerprint(userId, posting) : null;

    const own = fingerprint ? await deps.store.findOwnJob(userId, fingerprint) : null;
    if (!own && posting) {
      // Rows from before jobs were private to one person may have other people on them: never changed.
      const linked = await deps.store.findLinkedJobByFingerprint(userId, posting);
      if (linked) return { job: groundJob(linked), duplicate: true };
    }
    // Added before by this person: by its key, or from a reading that showed the company, title or
    // city differently. It stays one job (with its notes and dates), made from every reading of it.
    const readings = (await deps.store.listOwnJobs(userId)).map(groundJob).filter((j) => j.id === own?.id || samePosting(normalized, j));
    const known = own ? [own, ...readings.filter((j) => j.id !== own.id)] : readings;
    // Saved twice before and one removed from their list: the one still on it is updated, the other stays gone.
    const onList = known.length > 1 ? await deps.store.findLinkedJobs(userId, known.map((j) => j.id)) : [];
    const target = onList.find((j) => j !== null) ?? known[0];
    if (target) {
      entry.matched_loosely = target.id !== own?.id;
      // Oldest first, so a posting saved twice before this ends up saying the same thing on both.
      const before = (readings.length > 0 ? readings : [target]).reduceRight<NormalizedJob>((merged, next) => mergeReadings(next, merged), readings.at(-1) ?? target);
      return { job: await deps.store.refreshOwnJob(userId, target.id, mergeReadings(normalized, before)), duplicate: true };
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

    // The same person's other request (a double tap) saved it between our lookup and insert.
    const winner = fingerprint ? await deps.store.findOwnJob(userId, fingerprint) : null;
    if (!winner) throw new Error('job insert conflicted but no matching job was found');
    entry.insert_race = true;
    return { job: winner, duplicate: true };
  }
}
