import type { JobFromScreenshotResponse } from '@contracts/ai-api';
import type { AiMeta } from '@contracts/ai-feedback';
import { JOB_FIT_FORMULA_VERSION } from '@contracts/job';
import { parseMeta } from '@/features/ai-feedback/api';
import { validateCustomSkill } from '@/features/skills/custom-skill';
import { clearJobNotesDraft } from '@/lib/drafts';
import { withRetry } from '@/lib/retry';
import { requireUserId } from '@/lib/session';
import { createResource } from '@/lib/store/resource';
import { assertConfigured, supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/functions';
import { JobError, readFunctionError } from './errors';
import type { PreparedImage } from './image-prep';
import { syncAllReminders } from './reminders';
import { mapUserJobDetail, mapUserJobRows, parseFit } from './mappers';
import { MAX_INTERVIEWS, NOTES_MAX, type AppliedResume, type ApplicationPatch, type JobListItem, type JobRescoreResponse, type TrackerStatus, type UserJobDetail } from './types';

/** Everything on the application except the frozen résumé content (loaded only to view it). */
const DETAIL_COLUMNS = 'fit_breakdown, tracker_status, applied_at, next_followup_at, interview_dates, notes, applied_resume_id, applied_resume_title';

const JOB_COLUMNS =
  'id, title, company_name, location, work_mode, employment_type, required_skills, preferred_skills, experience_min, experience_max, education, salary_min, salary_max, salary_currency, salary_period, description_text, apply_url, deadline, created_at';

/** Reading screenshots takes 10-30 s; allow for a slow network on top. */
const SCAN_TIMEOUT_MS = 120_000;

// ---------------------------------------------------------------------------
// Detail cache: the scan result is shown instantly on the job screen, then
// refreshed from the database.
// ---------------------------------------------------------------------------

const detailCache = new Map<string, UserJobDetail>();
export const peekJobDetail = (jobId: string) => detailCache.get(jobId) ?? null;
export const primeJobDetail = (d: UserJobDetail) => void detailCache.set(d.job.id, d);
export const forgetJobDetail = (jobId: string) => void detailCache.delete(jobId);
export const clearJobCache = () => {
  detailCache.clear();
  scanMeta.clear();
  changes.clear();
  epoch++;
  myJobs.clear();
};

/**
 * How many times each job was changed from this phone. A read that started before a change can
 * answer after it, with the old status or dates; it must not undo what the person just did.
 */
const changes = new Map<string, number>();
const changed = (jobId: string) => void changes.set(jobId, (changes.get(jobId) ?? 0) + 1);
// Bumped on sign-out, so a read still running for the last person is never kept.
let epoch = 0;
const version = (jobId: string) => `${epoch}:${changes.get(jobId) ?? 0}`;

/** The AI call that read each freshly scanned job, so the person can say whether it read the post right. */
const scanMeta = new Map<string, AiMeta>();
export const peekScanMeta = (jobId: string) => scanMeta.get(jobId);

// ---------------------------------------------------------------------------
// Edge Functions
// ---------------------------------------------------------------------------

/** One job post, as screenshots of it or as its text. */
export type JobPostInput = { images: PreparedImage[] } | { text: string };

/** Sends the post to be read and matched. Screenshots are never stored anywhere. */
export async function scanJob(post: JobPostInput, opts: { resumeId?: string; signal?: AbortSignal } = {}): Promise<JobFromScreenshotResponse> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<JobFromScreenshotResponse>('job-from-screenshot', {
      body: {
        ...('text' in post ? { text: post.text.trim() } : { images: post.images.map(({ mediaType, base64 }) => ({ mediaType, base64 })) }),
        ...(opts.resumeId ? { resumeId: opts.resumeId } : {}),
      },
      signal: opts.signal,
      timeout: SCAN_TIMEOUT_MS,
    });
    if (error) throw error;
    if (!data?.job?.id) throw new JobError('internal_error');
    // Keep the saved application if this job was already on the list. Known only from the list (or
    // not at all, when someone has scanned this post before), it is partial until it's been read.
    const previous = detailCache.get(data.job.id);
    const listed = myJobs.snapshot().data?.find((j) => j.jobId === data.job.id);
    const meta = parseMeta(data.meta);
    if (meta) scanMeta.set(data.job.id, meta);
    primeJobDetail({
      job: data.job,
      fit: parseFit(data.fit),
      trackerStatus: (previous ?? listed)?.trackerStatus ?? 'saved',
      appliedAt: (previous ?? listed)?.appliedAt ?? null,
      nextFollowupAt: (previous ?? listed)?.nextFollowupAt ?? null,
      interviewDates: (previous ?? listed)?.interviewDates ?? [],
      notes: previous?.notes ?? '',
      appliedResume: previous?.appliedResume ?? null,
      ...((previous ? previous.partial : listed || data.duplicate) ? { partial: true } : {}),
    });
    changed(data.job.id);
    // A new job (or a new fit for one already there): the list reloads next time it's shown.
    myJobs.invalidate();
    return data;
  } catch (err) {
    throw new JobError(await readFunctionError(err));
  }
}

/** Recomputes Job Fit against the user's current résumé and skills. No AI, no quota. */
export async function rescoreJob(jobId: string, resumeId?: string): Promise<JobRescoreResponse> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<JobRescoreResponse>('job-rescore', {
      body: { jobId, ...(resumeId ? { resumeId } : {}) },
    });
    if (error) throw error;
    const fit = parseFit(data?.fit);
    const cached = detailCache.get(jobId);
    if (cached) primeJobDetail({ ...cached, fit });
    changed(jobId);
    patchListItem(jobId, { fitScore: fit?.score ?? null });
    return { fit };
  } catch (err) {
    throw new JobError(await readFunctionError(err));
  }
}

// ---------------------------------------------------------------------------
// Tables (RLS: the user's own user_jobs rows and the jobs linked to them)
// ---------------------------------------------------------------------------

export async function listMyJobs(): Promise<JobListItem[]> {
  assertConfigured();
  const userId = await requireUserId();
  return withRetry(async () => {
    const { data, error } = await supabase
      .from('user_jobs')
      .select('job_id, fit_score, fit_version:fit_breakdown->>formulaVersion, tracker_status, created_at, applied_at, next_followup_at, interview_dates, applied_resume_id, jobs(id, title, company_name, location, deadline, created_at)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return mapUserJobRows(data);
  });
}

/**
 * The person's jobs, shared by Home, Jobs and Interview. Every change below updates it, so all
 * screens agree at once. After each load, reminders are put back on a new phone and dropped for
 * jobs closed elsewhere (never prompts).
 */
export const myJobs = createResource(listMyJobs, {
  name: 'jobs',
  onLoaded: (rows) => {
    void syncAllReminders(rows);
    refreshOldScores(rows);
  },
});

// Scores saved by an older Job Fit formula, re-checked in the background once per session
// (no AI, no quota), two at a time so a long list doesn't flood the server.
const refreshed = new Set<string>();
function refreshOldScores(rows: JobListItem[]) {
  const old = rows.filter((r) => r.fitScore !== null && r.fitVersion < JOB_FIT_FORMULA_VERSION && !refreshed.has(r.jobId));
  for (const r of old) refreshed.add(r.jobId);
  const next = async (): Promise<void> => {
    const job = old.shift();
    if (!job) return;
    await rescoreJob(job.jobId).catch(() => refreshed.delete(job.jobId));
    return next();
  };
  void next();
  void next();
}

/** Changes one job in the shared list (if it's loaded). */
function patchListItem(jobId: string, fields: Partial<JobListItem>) {
  myJobs.update((list) => list.map((j) => (j.jobId === jobId ? { ...j, ...fields } : j)));
}
const dropListItem = (jobId: string) => myJobs.update((list) => list.filter((j) => j.jobId !== jobId));

/** null when the job isn't on the user's list (deleted, or not theirs). */
export async function getMyJob(jobId: string): Promise<UserJobDetail | null> {
  assertConfigured();
  const userId = await requireUserId();
  const before = version(jobId);
  const loaded = await withRetry(async () => {
    const { data, error } = await supabase
      .from('user_jobs')
      .select(`${DETAIL_COLUMNS}, jobs(${JOB_COLUMNS})`)
      .eq('user_id', userId)
      .eq('job_id', jobId)
      .maybeSingle();
    if (error) throw error;
    return mapUserJobDetail(data);
  });
  // Changed here while this was loading: what the change left in memory is newer than this answer.
  const stale = version(jobId) !== before;
  const newer = stale ? detailCache.get(jobId) : undefined;
  // Changed (or removed) from a list, with nothing in memory to go by: read it again.
  if (stale && !newer) return getMyJob(jobId);
  const detail = loaded && newer ? (newer.partial ? { ...loaded, fit: newer.fit } : { ...newer, job: loaded.job }) : loaded;
  if (detail) primeJobDetail(detail);
  // Not on this person's list any more (removed elsewhere): the shared list drops it too.
  else dropListItem(jobId);
  return detail;
}

/**
 * Takes a job off the person's list: their notes, dates, status and the frozen résumé copy go with
 * it. The job post itself stays (other people may have scanned it too). Safe to repeat.
 */
export async function removeMyJob(jobId: string): Promise<void> {
  assertConfigured();
  const userId = await requireUserId();
  await withRetry(async () => {
    const { error } = await supabase.from('user_jobs').delete().eq('user_id', userId).eq('job_id', jobId);
    if (error) throw error;
  });
  forgetJobDetail(jobId);
  changed(jobId);
  await clearJobNotesDraft(userId, jobId);
  scanMeta.delete(jobId);
  dropListItem(jobId);
}

/** Stages at or after applying: moving here stamps the applied date and links the résumé sent. */
const APPLIED_OR_LATER: TrackerStatus[] = ['applied', 'assessment', 'interview', 'offer'];

/**
 * The résumé most likely sent for this job: its tailored copy, else the primary résumé,
 * else the most recently edited one. null if the person has none.
 */
async function likelyResumeSent(userId: string, jobId: string): Promise<string | null> {
  const copy = await supabase.from('resumes').select('id').eq('user_id', userId).eq('target_job_id', jobId).order('updated_at', { ascending: false }).limit(1);
  if (copy.error) throw copy.error;
  if (copy.data?.[0]) return copy.data[0].id as string;
  const main = await supabase.from('resumes').select('id').eq('user_id', userId).order('is_primary', { ascending: false }).order('updated_at', { ascending: false }).limit(1);
  if (main.error) throw main.error;
  return (main.data?.[0]?.id as string | undefined) ?? null;
}

/**
 * Moves the job along the tracker. The first move to Applied or later stamps the applied date
 * and, if no résumé is linked yet, freezes a copy of the one most likely sent (the person can change it).
 */
export async function setTrackerStatus(
  jobId: string,
  status: TrackerStatus,
  current: { appliedAt: string | null; hasAppliedResume: boolean },
): Promise<{ appliedAt: string | null; appliedResume: AppliedResume | null | undefined }> {
  assertConfigured();
  const userId = await requireUserId();
  const applying = APPLIED_OR_LATER.includes(status);
  const stamp = applying && !current.appliedAt ? new Date().toISOString() : current.appliedAt;
  const linked = await withRetry(async () => {
    const patch: Record<string, unknown> = { tracker_status: status, applied_at: stamp };
    if (applying && !current.hasAppliedResume) {
      const resumeId = await likelyResumeSent(userId, jobId);
      if (resumeId) patch.applied_resume_id = resumeId;
    }
    const { data, error } = await supabase
      .from('user_jobs')
      .update(patch)
      .eq('user_id', userId)
      .eq('job_id', jobId)
      .select('applied_resume_id, applied_resume_title');
    if (error) throw error;
    const row = data?.[0] as { applied_resume_id?: string | null; applied_resume_title?: string | null } | undefined;
    return row?.applied_resume_title ? { id: row.applied_resume_id ?? null, title: row.applied_resume_title } : null;
  });
  const cached = detailCache.get(jobId);
  changed(jobId);
  if (cached) primeJobDetail({ ...cached, trackerStatus: status, appliedAt: stamp, appliedResume: linked });
  patchListItem(jobId, { trackerStatus: status, appliedAt: stamp, hasAppliedResume: current.hasAppliedResume || !!linked });
  return { appliedAt: stamp, appliedResume: linked };
}

/** Checks a patch against the database rules, so a bad value fails here with a clear message rather than as a 400. */
export function toApplicationRow(patch: ApplicationPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const iso = (s: string) => {
    const n = Date.parse(s);
    if (!Number.isFinite(n)) throw new JobError('bad_request');
    return new Date(n).toISOString();
  };
  if (patch.appliedAt !== undefined) row.applied_at = patch.appliedAt && iso(patch.appliedAt);
  if (patch.nextFollowupAt !== undefined) row.next_followup_at = patch.nextFollowupAt && iso(patch.nextFollowupAt);
  if (patch.interviewDates !== undefined) {
    const dates = [...new Set(patch.interviewDates.map(iso))].sort();
    if (dates.length > MAX_INTERVIEWS) throw new JobError('bad_request');
    row.interview_dates = dates;
  }
  if (patch.notes !== undefined) row.notes = patch.notes.trim() ? patch.notes.slice(0, NOTES_MAX) : null;
  if (patch.appliedResumeId !== undefined) row.applied_resume_id = patch.appliedResumeId;
  return row;
}

/** Saves edits to an application (dates, interviews, notes, the résumé sent) and returns the fresh detail. */
export async function updateApplication(jobId: string, patch: ApplicationPatch): Promise<UserJobDetail> {
  assertConfigured();
  const userId = await requireUserId();
  const row = toApplicationRow(patch);
  const detail = await withRetry(async () => {
    const { data, error } = await supabase
      .from('user_jobs')
      .update(row)
      .eq('user_id', userId)
      .eq('job_id', jobId)
      .select(`${DETAIL_COLUMNS}, jobs(${JOB_COLUMNS})`)
      .maybeSingle();
    if (error) throw error;
    return mapUserJobDetail(data);
  });
  if (!detail) throw new JobError('bad_request');
  changed(jobId);
  primeJobDetail(detail);
  patchListItem(jobId, {
    trackerStatus: detail.trackerStatus,
    appliedAt: detail.appliedAt,
    nextFollowupAt: detail.nextFollowupAt,
    interviewDates: detail.interviewDates,
    hasAppliedResume: !!detail.appliedResume,
  });
  return detail;
}

/** The résumé exactly as linked to this application ("as sent"). null if none is linked. */
export async function getAppliedResume(jobId: string): Promise<{ title: string; template: string | null; content: unknown } | null> {
  assertConfigured();
  const userId = await requireUserId();
  return withRetry(async () => {
    const { data, error } = await supabase
      .from('user_jobs')
      .select('applied_resume_title, applied_resume_template, applied_resume_content')
      .eq('user_id', userId)
      .eq('job_id', jobId)
      .maybeSingle();
    if (error) throw error;
    const row = data as { applied_resume_title?: string | null; applied_resume_template?: string | null; applied_resume_content?: unknown } | null;
    return row?.applied_resume_title ? { title: row.applied_resume_title, template: row.applied_resume_template ?? null, content: row.applied_resume_content } : null;
  });
}

/**
 * Adds a skill the person says they have ("I have this" on the skill-gap card). Uses the same
 * add_skill RPC as onboarding, which maps it to the catalog and ignores duplicates.
 */
export async function addMySkill(name: string): Promise<void> {
  assertConfigured();
  const checked = validateCustomSkill(name);
  if (!checked.ok) throw new JobError('bad_request');
  await withRetry(async () => {
    const { error } = await supabase.rpc('add_skill', { skill_name: checked.name });
    if (error) throw error;
  });
}
