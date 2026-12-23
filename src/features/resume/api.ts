import { RESUME_LIMITS, ResumeContentSchema, type ResumeContent, type ResumeRow, type ResumeTemplate } from '@contracts/resume.ts';
import { i18n } from '@/i18n';
import { clearDraftsForResume } from '@/lib/drafts';
import { toFriendlyError, type FriendlyError } from '@/lib/errors';
import { withRetry } from '@/lib/retry';
import { proPriceParams } from '@/lib/pro-plan';
import { createResource } from '@/lib/store/resource';
import { assertConfigured, supabase } from '@/lib/supabase';
import { normalizeContent, normalizeTemplate } from './content';

/** Résumé CRUD over public.resumes. RLS limits every query to the signed-in user's rows. */

const COLUMNS = 'id, user_id, title, template, content, target_role_id, target_job_id, ats_score, is_primary, created_at, updated_at';
/** Same numbers as the database trigger (see RESUME_LIMITS and limits.test.ts). */
export const FREE_RESUME_LIMIT = RESUME_LIMITS.free;
export const PRO_RESUME_LIMIT = RESUME_LIMITS.pro;
export const TITLE_MAX = 80;
/** Stored in the database, so it stays English like the rest of the résumé data. */
export const DEFAULT_TITLE = 'My résumé';

/** "You can keep 3 résumés on the free plan…": the real free limit, and Pro as coming soon (it can't be bought yet). */
export function resumeLimitMessage(): string {
  return i18n.t('resume:errors.limit', { limit: FREE_RESUME_LIMIT, proLimit: PRO_RESUME_LIMIT, ...proPriceParams() });
}

type PgError = { message?: string; code?: string; hint?: string; details?: string } | null;

function fail(error: PgError, status?: number): never {
  throw Object.assign(new Error(error?.message ?? 'Request failed'), {
    code: error?.code,
    hint: error?.hint,
    status,
  });
}

function validationError(message: string): Error {
  return Object.assign(new Error(message), { code: 'validation_failed' });
}

export function isResumeLimitError(err: unknown): boolean {
  const e = err as { hint?: string; message?: string; code?: string } | null;
  return e?.hint === 'resume_limit' || e?.code === 'resume_limit' || /resume limit reached/i.test(e?.message ?? '');
}

/** Friendly copy for any résumé API failure. */
export function toFriendlyResumeError(err: unknown): FriendlyError {
  if (isResumeLimitError(err)) return { message: resumeLimitMessage(), retryable: false };
  const e = err as { code?: string } | null;
  if (e?.code === 'validation_failed') {
    return { message: i18n.t('resume:errors.validation'), retryable: false };
  }
  if (e?.code === 'not_found' || e?.code === 'PGRST116') {
    return { message: i18n.t('resume:errors.notFound'), retryable: false };
  }
  return toFriendlyError(err);
}

/** Parses a DB row leniently: bad content or template never crash a screen. */
export function parseResumeRow(raw: unknown): ResumeRow | null {
  const r = raw as Partial<Record<keyof ResumeRow, unknown>> | null;
  if (!r || typeof r.id !== 'string') return null;
  const score = typeof r.ats_score === 'number' ? r.ats_score : null;
  return {
    id: r.id,
    user_id: typeof r.user_id === 'string' ? r.user_id : '',
    title: typeof r.title === 'string' && r.title.trim() ? r.title : DEFAULT_TITLE,
    template: normalizeTemplate(r.template),
    content: normalizeContent(r.content),
    target_role_id: typeof r.target_role_id === 'string' ? r.target_role_id : null,
    target_job_id: typeof r.target_job_id === 'string' ? r.target_job_id : null,
    ats_score: score,
    is_primary: r.is_primary === true,
    created_at: typeof r.created_at === 'string' ? r.created_at : '',
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : '',
  };
}

/** Throws a validation error unless the content matches the contract. */
export function validateContent(content: ResumeContent): ResumeContent {
  const parsed = ResumeContentSchema.safeParse(content);
  if (!parsed.success) throw validationError('Résumé content failed validation');
  return parsed.data;
}

export type TitleProblem = 'empty' | 'tooLong';

/**
 * Private-use characters (U+E000–U+F8FF and planes 15–16) are icon-font glyphs, e.g. an
 * Ionicons pencil copied along with a title on web. They show as boxes in the PDF and the
 * list, so names never keep them.
 */
const PRIVATE_USE = /[\uE000-\uF8FF]|[\u{F0000}-\u{FFFFD}]|[\u{100000}-\u{10FFFD}]/gu;

/** The title as it will be saved: icon glyphs removed, spaces squashed and trimmed (not yet cut to TITLE_MAX). */
function normalizeTitle(raw: string): string {
  return raw.replace(PRIVATE_USE, '').replace(/\s+/g, ' ').trim();
}

/** Why a typed name can't be saved, or null if it can. Normalised first, as cleanTitle does. */
export function titleProblem(raw: string): TitleProblem | null {
  const t = normalizeTitle(raw);
  if (!t) return 'empty';
  return t.length > TITLE_MAX ? 'tooLong' : null;
}

export function cleanTitle(title: string): string {
  const t = normalizeTitle(title).slice(0, TITLE_MAX).trim();
  if (!t) throw validationError('Title is empty');
  return t;
}

function clampScore(score: number | null): number | null {
  return score === null || !Number.isFinite(score) ? null : Math.max(0, Math.min(100, Math.round(score)));
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw Object.assign(new Error('Not signed in'), { code: 'session_expired' });
  return id;
}

export async function listResumes(): Promise<ResumeRow[]> {
  assertConfigured();
  return withRetry(async () => {
    const { data, error, status } = await supabase
      .from('resumes')
      .select(COLUMNS)
      .order('is_primary', { ascending: false })
      .order('updated_at', { ascending: false });
    if (error) fail(error, status);
    return ((data ?? []) as unknown[]).map(parseResumeRow).filter((r): r is ResumeRow => r !== null);
  });
}

/**
 * The person's résumés, shared by Home, the Résumés tab and the job page. Every change below
 * updates it, so all screens agree at once.
 */
export const myResumes = createResource(listResumes, { name: 'resumes' });

const patchResume = (id: string, fields: Partial<ResumeRow>) => myResumes.update((list) => list.map((r) => (r.id === id ? { ...r, ...fields } : r)));

export async function getResume(id: string): Promise<ResumeRow> {
  assertConfigured();
  return withRetry(async () => {
    const { data, error, status } = await supabase.from('resumes').select(COLUMNS).eq('id', id).maybeSingle();
    if (error) fail(error, status);
    const row = parseResumeRow(data);
    if (!row) throw Object.assign(new Error('Résumé not found'), { code: 'not_found' });
    return row;
  });
}

export type CreateResumeInput = {
  content: ResumeContent;
  title?: string;
  template?: ResumeTemplate;
  target_role_id?: string | null;
  target_job_id?: string | null;
  ats_score?: number | null;
};

/** Creates a résumé. The user's first résumé becomes their primary one. */
export async function createResume(input: CreateResumeInput): Promise<ResumeRow> {
  assertConfigured();
  const content = validateContent(input.content);
  const title = cleanTitle(input.title || DEFAULT_TITLE);
  const userId = await currentUserId();

  // The database also makes a person's first résumé the main one, if this count fails.
  const { count } = await supabase.from('resumes').select('id', { count: 'exact', head: true });
  const row = {
    user_id: userId,
    title,
    template: normalizeTemplate(input.template),
    content,
    target_role_id: input.target_role_id ?? null,
    target_job_id: input.target_job_id ?? null,
    ats_score: clampScore(input.ats_score ?? null),
    is_primary: count === 0,
  };
  // Not retried: an insert that reached the server but lost its reply would duplicate.
  const { data, error, status } = await supabase.from('resumes').insert(row).select(COLUMNS).single();
  if (error) fail(error, status);
  const parsed = parseResumeRow(data);
  if (!parsed) fail({ message: 'Bad insert response' }, status);
  myResumes.update((list) => [...list.map((r) => (parsed.is_primary ? { ...r, is_primary: false } : r)), parsed]);
  // The server orders the list (main first, then latest edited): reload it next time it's shown.
  myResumes.invalidate();
  return parsed;
}

export type UpdateResumePatch = {
  content?: ResumeContent;
  title?: string;
  template?: ResumeTemplate;
  ats_score?: number | null;
  target_role_id?: string | null;
  target_job_id?: string | null;
};

/** Saves a partial update. Content is validated against the contract first. */
export async function updateResume(id: string, patch: UpdateResumePatch): Promise<{ updated_at: string }> {
  assertConfigured();
  const row: Record<string, unknown> = {};
  if (patch.content !== undefined) row.content = validateContent(patch.content);
  if (patch.title !== undefined) row.title = cleanTitle(patch.title);
  if (patch.template !== undefined) row.template = normalizeTemplate(patch.template);
  if (patch.ats_score !== undefined) row.ats_score = clampScore(patch.ats_score);
  if (patch.target_role_id !== undefined) row.target_role_id = patch.target_role_id;
  if (patch.target_job_id !== undefined) row.target_job_id = patch.target_job_id;
  if (Object.keys(row).length === 0) return { updated_at: new Date().toISOString() };

  return withRetry(async () => {
    const { data, error, status } = await supabase.from('resumes').update(row).eq('id', id).select('updated_at').maybeSingle();
    if (error) fail(error, status);
    if (!data) throw Object.assign(new Error('Résumé not found'), { code: 'not_found' });
    const updated_at = String((data as { updated_at: unknown }).updated_at ?? '');
    patchResume(id, { ...(row as Partial<ResumeRow>), updated_at });
    return { updated_at };
  });
}

/** Deletes a résumé. If it was the primary one, the most recently edited remaining résumé takes over. */
export async function deleteResume(id: string): Promise<void> {
  assertConfigured();
  const { data, error, status } = await supabase.from('resumes').delete().eq('id', id).select('id, is_primary');
  if (error) fail(error, status);
  myResumes.update((list) => list.filter((r) => r.id !== id));
  await clearDraftsForResume(id);
  const wasPrimary = ((data ?? []) as { is_primary?: boolean }[]).some((r) => r.is_primary);
  if (!wasPrimary) return;
  const next = await supabase.from('resumes').select('id').order('updated_at', { ascending: false }).limit(1);
  const nextId = (next.data as { id: string }[] | null)?.[0]?.id;
  if (nextId) await setPrimaryResume(nextId).catch(() => {});
}

/** Copies a résumé as "<title> (copy)". Counts towards the résumé limit. */
export async function duplicateResume(id: string): Promise<ResumeRow> {
  const src = await getResume(id);
  const suffix = ' (copy)';
  return createResume({
    content: src.content,
    title: src.title.slice(0, TITLE_MAX - suffix.length) + suffix,
    template: src.template,
    target_role_id: src.target_role_id,
    target_job_id: src.target_job_id,
    ats_score: src.ats_score,
  });
}

/**
 * Whether the user can create another résumé. Checked before an AI import so
 * nobody spends an AI credit on a résumé they then can't save. Best effort:
 * says yes when unsure, because the database enforces the limit anyway.
 */
export async function canCreateResume(): Promise<boolean> {
  try {
    assertConfigured();
    const { count, error } = await supabase.from('resumes').select('id', { count: 'exact', head: true });
    if (error || count === null) return true;
    if (count < FREE_RESUME_LIMIT) return true;
    if (count >= PRO_RESUME_LIMIT) return false;
    const { data } = await supabase.rpc('is_pro');
    return data === true;
  } catch {
    return true;
  }
}

/**
 * Makes one résumé the primary, in one database transaction (set_primary_resume), so a failure
 * never leaves the person without a main résumé. Before that migration is applied, falls back to
 * clearing the old primary and then setting the new one (a unique index allows one per person).
 */
export async function setPrimaryResume(id: string): Promise<void> {
  assertConfigured();
  const userId = await currentUserId();
  await withRetry(async () => {
    const rpc = await supabase.rpc('set_primary_resume', { p_id: id });
    if (!rpc.error) return;
    if (!isMissingFunction(rpc.error)) fail(rpc.error, rpc.status);
    const clear = await supabase.from('resumes').update({ is_primary: false }).eq('user_id', userId).eq('is_primary', true).neq('id', id);
    if (clear.error) fail(clear.error, clear.status);
    const set = await supabase.from('resumes').update({ is_primary: true }).eq('id', id);
    if (set.error) fail(set.error, set.status);
  });
  myResumes.update((list) => list.map((r) => ({ ...r, is_primary: r.id === id })));
  myResumes.invalidate();
}

/** The database doesn't have the function yet (migration not applied). */
const isMissingFunction = (e: { code?: string }) => e.code === 'PGRST202' || e.code === '42883';
