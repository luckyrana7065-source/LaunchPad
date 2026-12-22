import type { JobFromScreenshotResponse } from '@contracts/ai-api';
import type { AiMeta } from '@contracts/ai-feedback';
import { parseMeta } from '@/features/ai-feedback/api';
import { validateCustomSkill } from '@/features/skills/custom-skill';
import { withRetry } from '@/lib/retry';
import { assertConfigured, supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/functions';
import { JobError, readFunctionError } from './errors';
import type { PreparedImage } from './image-prep';
import { mapUserJobDetail, mapUserJobRows, parseFit } from './mappers';
import type { JobListItem, JobRescoreResponse, TrackerStatus, UserJobDetail } from './types';

const JOB_COLUMNS =
  'id, title, company_name, location, work_mode, employment_type, required_skills, preferred_skills, experience_min, experience_max, education, salary_min, salary_max, salary_currency, salary_period, description_text, apply_url, deadline, created_at';

/** Reading screenshots takes 10-30 s; allow for a slow network on top. */
const SCAN_TIMEOUT_MS = 120_000;

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new JobError('unauthorized');
  return id;
}

// ---------------------------------------------------------------------------
// Detail cache: the scan result is shown instantly on the job screen, then
// refreshed from the database.
// ---------------------------------------------------------------------------

const detailCache = new Map<string, UserJobDetail>();
export const peekJobDetail = (jobId: string) => detailCache.get(jobId) ?? null;
export const primeJobDetail = (d: UserJobDetail) => void detailCache.set(d.job.id, d);
export const clearJobCache = () => {
  detailCache.clear();
  scanMeta.clear();
};

/** The AI call that read each freshly scanned job, so the person can say whether it read the post right. */
const scanMeta = new Map<string, AiMeta>();
export const peekScanMeta = (jobId: string) => scanMeta.get(jobId);

// ---------------------------------------------------------------------------
// Edge Functions
// ---------------------------------------------------------------------------

/** Sends the screenshots to be read and matched. They are never stored anywhere. */
export async function scanJob(images: PreparedImage[], opts: { resumeId?: string; signal?: AbortSignal } = {}): Promise<JobFromScreenshotResponse> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<JobFromScreenshotResponse>('job-from-screenshot', {
      body: { images: images.map(({ mediaType, base64 }) => ({ mediaType, base64 })), ...(opts.resumeId ? { resumeId: opts.resumeId } : {}) },
      signal: opts.signal,
      timeout: SCAN_TIMEOUT_MS,
    });
    if (error) throw error;
    if (!data?.job?.id) throw new JobError('internal_error');
    // Keep the saved tracker status if this job was already on the list.
    const previous = detailCache.get(data.job.id);
    const meta = parseMeta(data.meta);
    if (meta) scanMeta.set(data.job.id, meta);
    primeJobDetail({ job: data.job, fit: parseFit(data.fit), trackerStatus: previous?.trackerStatus ?? 'saved', appliedAt: previous?.appliedAt ?? null });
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
  const userId = await currentUserId();
  return withRetry(async () => {
    const { data, error } = await supabase
      .from('user_jobs')
      .select('job_id, fit_score, tracker_status, created_at, jobs(id, title, company_name, location, created_at)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return mapUserJobRows(data);
  });
}

/** null when the job isn't on the user's list (deleted, or not theirs). */
export async function getMyJob(jobId: string): Promise<UserJobDetail | null> {
  assertConfigured();
  const userId = await currentUserId();
  const detail = await withRetry(async () => {
    const { data, error } = await supabase
      .from('user_jobs')
      .select(`fit_breakdown, tracker_status, applied_at, jobs(${JOB_COLUMNS})`)
      .eq('user_id', userId)
      .eq('job_id', jobId)
      .maybeSingle();
    if (error) throw error;
    return mapUserJobDetail(data);
  });
  if (detail) primeJobDetail(detail);
  return detail;
}

/** Moves the job along the tracker. Stamps applied_at the first time it's marked applied. */
export async function setTrackerStatus(jobId: string, status: TrackerStatus, appliedAt: string | null): Promise<{ appliedAt: string | null }> {
  assertConfigured();
  const userId = await currentUserId();
  const stamp = status === 'applied' && !appliedAt ? new Date().toISOString() : appliedAt;
  await withRetry(async () => {
    const { error } = await supabase
      .from('user_jobs')
      .update({ tracker_status: status, applied_at: stamp })
      .eq('user_id', userId)
      .eq('job_id', jobId);
    if (error) throw error;
  });
  const cached = detailCache.get(jobId);
  if (cached) primeJobDetail({ ...cached, trackerStatus: status, appliedAt: stamp });
  return { appliedAt: stamp };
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
