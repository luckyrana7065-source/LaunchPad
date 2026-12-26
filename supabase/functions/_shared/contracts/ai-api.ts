// Request/response contract for the AI Edge Functions. The app sends exactly these
// shapes; the functions validate them with these schemas before doing anything.
import { z } from 'zod';
import type { ResumeContent } from './resume.ts';
import type { JobFitResult, JobSummary } from './job.ts';
import type { AiMeta } from './ai-feedback.ts';

/** Max decoded upload sizes. Clients must check before sending. */
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // per image, after client-side downscale
export const MAX_IMAGES_PER_JOB = 3; // one posting often spans several screens
export const MAX_ROUGH_TEXT_CHARS = 12000;
/** A job post pasted as text. A long posting is about 8,000 characters. */
export const MIN_JOB_TEXT_CHARS = 80;
export const MAX_JOB_TEXT_CHARS = 15_000;
export const IMAGE_MAX_EDGE_PX = 1568; // downscale target; larger adds cost without accuracy

const base64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/, 'must be base64');

// ---- resume-ai ------------------------------------------------------------

export const ResumeAiRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('structure'),
    /** 'rough' = free-text notes typed by the user; 'pdf' = uploaded résumé file. */
    source: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('rough'), text: z.string().min(20).max(MAX_ROUGH_TEXT_CHARS) }),
      z.object({ kind: z.literal('pdf'), base64 }),
    ]),
    targetRoleTitle: z.string().max(120).optional(),
  }),
  z.object({
    action: z.literal('rewrite_bullets'),
    bullets: z.array(z.string().min(3).max(300)).min(1).max(8),
    context: z.object({
      title: z.string().max(120),
      company: z.string().max(120).optional(),
      targetRoleTitle: z.string().max(120).optional(),
      jobKeywords: z.array(z.string().max(60)).max(30).optional(),
    }),
  }),
  z.object({
    action: z.literal('write_summary'),
    resume: z.unknown(), // validated server-side against ResumeContentSchema
    targetRoleTitle: z.string().max(120).optional(),
    jobKeywords: z.array(z.string().max(60)).max(30).optional(),
    /** Answer as Server-Sent Events (SummaryStreamEvent) instead of one JSON body. Older servers ignore it. */
    stream: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('tailor'),
    resume: z.unknown(), // validated server-side against ResumeContentSchema
    job: z.object({
      title: z.string().min(1).max(160),
      company: z.string().max(160).optional(),
      requiredSkills: z.array(z.string().max(60)).max(40),
      preferredSkills: z.array(z.string().max(60)).max(40),
      /** Terms from the posting's description (extractJdKeywords). */
      keywords: z.array(z.string().max(60)).max(30),
    }),
  }),
]);
export type ResumeAiRequest = z.infer<typeof ResumeAiRequestSchema>;

export type StructureResponse = {
  resume: ResumeContent;
  /** Plain-English notes, e.g. "We couldn't find dates for your internship." */
  warnings: string[];
  /** Which AI call produced this, for feedback. Absent from older servers. */
  meta?: AiMeta;
};
export type RewriteBulletsResponse = {
  bullets: { original: string; improved: string; why: string }[];
  meta?: AiMeta;
};
export type WriteSummaryResponse = { summary: string; meta?: AiMeta };

/** At most this many bullets are rewritten per tailoring, so the review stays short. */
export const TAILOR_MAX_BULLETS = 6;

/** A bullet in the résumé: experience[item].bullets[bullet] or projects[item].bullets[bullet]. */
export type TailorBulletRef = { section: 'experience' | 'projects'; item: number; bullet: number };

/** One proposed edit. `original` is always the résumé's current text, never the model's echo. */
export type TailorChange =
  | { kind: 'summary'; original: string; improved: string; why: string }
  | ({ kind: 'bullet'; original: string; improved: string; why: string } & TailorBulletRef);

export type TailorResponse = {
  /** Summary first (if any), then bullets in résumé order. */
  changes: TailorChange[];
  /** Suggestions dropped because they named a skill or tool the résumé doesn't show. */
  removed: number;
  meta?: AiMeta;
};

/**
 * write_summary with stream: true answers `text/event-stream` with these events, in order:
 * one `meta`, any number of `delta` (append `text`), then exactly one `done` (the cleaned summary,
 * which replaces the streamed text) or `error`. Each `data:` line is JSON. Requests that fail
 * before the stream opens (auth, validation, quota) get the usual JSON error and status instead.
 */
export type SummaryStreamEvent =
  | { event: 'meta'; data: AiMeta }
  | { event: 'delta'; data: { text: string } }
  | { event: 'done'; data: { summary: string } }
  | { event: 'error'; data: { error: AiErrorCode; error_id?: string } };
export const SUMMARY_STREAM_CONTENT_TYPE = 'text/event-stream';

// ---- job-from-screenshot ----------------------------------------------------

/** One posting: 1-3 screenshots of it, or its text pasted (never both). Older servers take only images. */
export const JobFromScreenshotRequestSchema = z
  .object({
    images: z
      .array(z.object({ mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']), base64 }))
      .min(1)
      .max(MAX_IMAGES_PER_JOB)
      .optional(),
    text: z.string().trim().min(MIN_JOB_TEXT_CHARS).max(MAX_JOB_TEXT_CHARS).optional(),
    /** Résumé to score against; defaults to the user's primary résumé. */
    resumeId: z.string().uuid().optional(),
  })
  .refine((r) => (r.images === undefined) !== (r.text === undefined), 'send images or text');
export type JobFromScreenshotRequest = z.infer<typeof JobFromScreenshotRequestSchema>;

export type JobFromScreenshotResponse = {
  job: JobSummary;
  fit: JobFitResult | null; // null when the user has no résumé or skills yet
  /** true when this person had added this posting before (matched by fingerprint). */
  duplicate: boolean;
  /** The extraction call, for "did we read this right?" feedback. Absent for duplicates read before. */
  meta?: AiMeta;
};

// ---- errors ---------------------------------------------------------------

/** Every AI function error body is { error: AiErrorCode }, plus error_id on 500s. */
export const AI_ERROR_CODES = [
  'unauthorized',
  'bad_request',
  'payload_too_large',
  'quota_exceeded', // this feature's limit for the month (or, for Pro rewrites, the day) is reached
  'monthly_cap', // the person's AI calls this month cost their plan's spending cap: back on the 1st
  'not_a_job_posting',
  'unreadable', // the file or image couldn't be read
  'ai_unavailable', // model provider down / overloaded / refused
  'internal_error',
] as const;
export type AiErrorCode = (typeof AI_ERROR_CODES)[number];

/** Features metered in public.ai_usage. */
export const AI_FEATURES = [
  'resume_structure',
  'resume_rewrite',
  'resume_summary',
  'job_screenshot',
  'resume_tailor',
  'interview_questions',
  'interview_feedback',
  'sprint_lesson',
  'sprint_task',
  'skill_check',
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];
