import { z } from 'zod';

/**
 * Every analytics event the app may send, with the only properties it may carry.
 * Properties are enums, counts or bands, never free text, so no personal details or résumé
 * content can leak through an event. A property that doesn't fit is a bug: the event is dropped.
 */
const band = z.enum(['low', 'mid', 'high']);
/** Which list of open jobs an action came from: the ones picked for the person, or all of them. */
const openJobList = z.enum(['suggested', 'open']);

export const ANALYTICS_EVENTS = {
  /** A screen was shown. `screen` is the route pattern, e.g. "/resume/[id]", never real ids. */
  screen_viewed: z.object({ screen: z.string().regex(/^[\w/()[\]-]{1,80}$/) }),
  onboarding_completed: z.object({}),
  career_role_chosen: z.object({}),
  career_quiz_retaken: z.object({}),
  career_goal_switched: z.object({}),
  resume_created: z.object({ source: z.enum(['profile', 'pdf', 'rough']) }),
  resume_exported: z.object({ result: z.enum(['printed', 'shared', 'saved']) }),
  ai_suggestion_applied: z.object({ kind: z.enum(['bullet', 'summary']) }),
  job_scanned: z.object({ outcome: z.enum(['ok', 'failed']), source: z.enum(['screenshots', 'text']).optional() }),
  job_rechecked: z.object({ fit: band.nullable() }),
  /** Tailoring saved: how many changes were offered and kept, and how much Job Fit rose. */
  resume_tailored: z.object({
    offered: z.number().int().min(0).max(10),
    accepted: z.number().int().min(0).max(10),
    fitGain: z.number().int().min(-100).max(100).nullable(),
    copy: z.enum(['new', 'updated']),
  }),
  job_status_changed: z.object({
    status: z.enum(['saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn']),
    /** Where it was moved: the job screen, or the tracker's list or board. */
    via: z.enum(['detail', 'list', 'board']).optional(),
  }),
  /** A job was taken off the person's list: the stage it was at, nothing about the job. */
  job_removed: z.object({ status: z.enum(['saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn']) }),
  /** A follow-up or interview date was set. No dates or job details. */
  application_date_set: z.object({ kind: z.enum(['followup', 'interview', 'applied']), reminders: z.enum(['on', 'off', 'unsupported']) }),
  /** The tracker was viewed as a list or a board. */
  tracker_view_changed: z.object({ view: z.enum(['list', 'board']) }),
  /** The Jobs page was switched between jobs picked for the person, employers' open jobs and their own list. */
  jobs_tab_changed: z.object({ tab: z.enum(['suggested', 'open', 'mine']) }),
  /** Apply was tapped on an open job (an employer's own page opened), from the suggested or the full list. */
  open_job_apply: z.object({ from: openJobList.optional() }),
  /** The person said they applied to an open job (it went on their list as Applied). */
  open_job_applied: z.object({}),
  /** An open job was saved to the person's list without applying. */
  open_job_saved: z.object({}),
  /** "Check your Job Fit" on an open job: the outcome only (no job or score details beyond the band), and which list it was on. */
  job_fit_checked: z.object({ result: z.enum(['scored', 'no_profile', 'quota', 'failed']), fit: band.nullable(), from: openJobList.optional() }),
  /** The jobs picked for the person were shown: how many (no job or profile details). */
  suggested_jobs_shown: z.object({ count: z.number().int().min(0).max(100) }),
  /** "Show more" on For you: picks on screen after it, and whether it read older jobs to find them. */
  suggested_jobs_more: z.object({ shown: z.number().int().min(0).max(100_000), lookedFurther: z.boolean() }),
  /** A mock interview round was started: its length and whether it was for a saved job. */
  interview_started: z.object({ length: z.union([z.literal(3), z.literal(5)]), forJob: z.boolean() }),
  /** Feedback on one answer: its score band and which try it was. */
  interview_answered: z.object({ score: band, attempt: z.number().int().min(1).max(3) }),
  /** A round was finished: how many questions were answered, and the overall band. */
  interview_completed: z.object({ answered: z.number().int().min(0).max(10), total: z.number().int().min(1).max(10), score: band.nullable() }),
  /** A skill sprint was started or picked up again: its length and level (no skill names). */
  sprint_started: z.object({ minutes: z.union([z.literal(5), z.literal(10), z.literal(20)]), level: z.number().int().min(0).max(2), resumed: z.boolean(), suggested: z.boolean() }),
  /** The sprint quiz was checked: its score band. */
  sprint_quiz_checked: z.object({ score: band }),
  /** The sprint task was checked: passed or not, and which try. */
  /** A skill test ("I have this" on a job's skill gap) was opened; resumed = picked up again today. */
  skill_test_started: z.object({ resumed: z.boolean() }),
  /** A skill test was submitted: passed (6 of 8 or more) and how many were right. */
  skill_test_finished: z.object({ passed: z.boolean(), correct: z.number().int().min(0).max(8) }),
  sprint_task_checked: z.object({ passed: z.boolean(), attempt: z.number().int().min(1).max(2) }),
  /** A sprint was finished: level, whether the task was done, whether a badge was earned, and the streak length. */
  sprint_completed: z.object({ level: z.number().int().min(0).max(2), task: z.boolean(), badge: z.boolean(), streak: z.number().int().min(0).max(3650) }),
} as const;

export type AnalyticsEvent = keyof typeof ANALYTICS_EVENTS;
export type AnalyticsProps<E extends AnalyticsEvent> = z.input<(typeof ANALYTICS_EVENTS)[E]>;

/** Checks an event against the catalogue. Returns the clean properties, or null to drop it. */
export function validateEvent<E extends AnalyticsEvent>(event: E, props: unknown): Record<string, unknown> | null {
  const schema = ANALYTICS_EVENTS[event] as z.ZodType<Record<string, unknown>> | undefined;
  if (!schema) return null;
  const parsed = (schema as unknown as z.ZodObject).strict().safeParse(props ?? {});
  return parsed.success ? (parsed.data as Record<string, unknown>) : null;
}

/** A 0–100 score as a coarse band, so analytics never hold exact scores tied to a person. */
export function scoreBand(score: number | null | undefined): z.infer<typeof band> | null {
  if (score == null) return null;
  return score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low';
}
