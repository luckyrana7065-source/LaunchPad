import { RESUME_LIMITS, RESUME_TEMPLATES, ResumeContentSchema, type ResumeContent, type ResumeRow, type ResumeTemplate } from '@contracts/resume.ts';
import { z } from 'zod';
import { i18n } from '@/i18n';
import { clearDraftsForResume } from '@/lib/drafts';
import { toFriendlyError, type FriendlyError } from '@/lib/errors';
import { dataOf, isMissingFunction, runQuery } from '@/lib/query';
import { requireUserId } from '@/lib/session';
import { proPriceParams } from '@/lib/pro-plan';
import { createResource } from '@/lib/store/resource';
import { keepOnPhone } from '@/lib/store/saved';
import { screenPart } from '@/lib/store/screen';
import { assertConfigured, supabase } from '@/lib/supabase';
import { normalizeContent, normalizeTemplate } from './content';

/** Résumé CRUD over public.resumes. RLS limits every query to the signed-in user's rows. */

const COLUMNS = 'id, user_id, title, template, content, target_role_id, target_job_id, ats_score, is_primary, created_at, updated_at';
/** Without the content: a list shows none of it, and it is most of the download. */
const LIST_COLUMNS =
  'id, title, template, headline:content->>headline, full_name:content->contact->>fullName, target_role_id, target_job_id, ats_score, is_primary, created_at, updated_at';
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

/** A résumé as lists show it. Opening one reads its content (getResume). */
export const ResumeListItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  template: z.enum(RESUME_TEMPLATES),
  /** The line under the title: the person's headline, else their name. */
  headline: z.string(),
  target_role_id: z.string().nullable(),
  target_job_id: z.string().nullable(),
  ats_score: z.number().nullable(),
  is_primary: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ResumeListItem = z.infer<typeof ResumeListItemSchema>;

type RawRow = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** Parses a DB row leniently: an odd value never crashes a screen. */
function parseListItem(raw: unknown): ResumeListItem | null {
  const r = raw as RawRow | null;
  if (!r || typeof r.id !== 'string') return null;
  return {
    id: r.id,
    title: text(r.title).trim() ? text(r.title) : DEFAULT_TITLE,
    template: normalizeTemplate(r.template),
    headline: text(r.headline) || text(r.full_name),
    target_role_id: text(r.target_role_id) || null,
    target_job_id: text(r.target_job_id) || null,
    ats_score: typeof r.ats_score === 'number' ? r.ats_score : null,
    is_primary: r.is_primary === true,
    created_at: text(r.created_at),
    updated_at: text(r.updated_at),
  };
}

/** The same for a whole résumé: bad content never crashes a screen either. */
export function parseResumeRow(raw: unknown): ResumeRow | null {
  const item = parseListItem(raw);
  if (!item) return null;
  const { headline: _, ...rest } = item;
  return { ...rest, user_id: text((raw as RawRow).user_id), content: normalizeContent((raw as RawRow).content) };
}

const headlineOf = (content: ResumeContent) => content.headline || content.contact.fullName;
const toListItem = ({ content, user_id: _, ...row }: ResumeRow): ResumeListItem => ({ ...row, headline: headlineOf(content) });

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

async function listResumes(): Promise<ResumeListItem[]> {
  const readList = () =>
    runQuery<unknown>(() => supabase.from('resumes').select(LIST_COLUMNS).order('is_primary', { ascending: false }).order('updated_at', { ascending: false }));
  const rows = await screenPart('resumes', readList);
  return ((rows ?? []) as unknown[]).map(parseListItem).filter((r): r is ResumeListItem => r !== null);
}

/**
 * The person's résumés (main first, then latest edited), shared by Home, the Résumés tab and the
 * job page. Every change below updates it, so all screens agree at once.
 */
export const myResumes = keepOnPhone('resumes', createResource(listResumes, { name: 'resumes' }), z.array(ResumeListItemSchema));

const patchResume = (id: string, fields: Partial<ResumeListItem>) => myResumes.update((list) => list.map((r) => (r.id === id ? { ...r, ...fields } : r)));

const notFound = () => Object.assign(new Error('Résumé not found'), { code: 'not_found' });

export async function getResume(id: string): Promise<ResumeRow> {
  assertConfigured();
  const row = parseResumeRow(await runQuery(() => supabase.from('resumes').select(COLUMNS).eq('id', id).maybeSingle()));
  if (!row) throw notFound();
  return row;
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
  const userId = await requireUserId();

  const row = {
    user_id: userId,
    title,
    template: normalizeTemplate(input.template),
    content,
    target_role_id: input.target_role_id ?? null,
    target_job_id: input.target_job_id ?? null,
    ats_score: clampScore(input.ats_score ?? null),
    // The database makes a person's first résumé the main one too, for when the list isn't loaded.
    is_primary: myResumes.snapshot().data?.length === 0,
  };
  // Not retried: an insert that reached the server but lost its reply would duplicate.
  const parsed = parseResumeRow(dataOf(await supabase.from('resumes').insert(row).select(COLUMNS).single()));
  if (!parsed) throw new Error('Bad insert response');
  myResumes.update((list) => [...list.filter((r) => r.id !== parsed.id).map((r) => (parsed.is_primary ? { ...r, is_primary: false } : r)), toListItem(parsed)]);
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
  const fields: Partial<Omit<ResumeListItem, 'headline'>> = {};
  if (patch.title !== undefined) fields.title = cleanTitle(patch.title);
  if (patch.template !== undefined) fields.template = normalizeTemplate(patch.template);
  if (patch.ats_score !== undefined) fields.ats_score = clampScore(patch.ats_score);
  if (patch.target_role_id !== undefined) fields.target_role_id = patch.target_role_id;
  if (patch.target_job_id !== undefined) fields.target_job_id = patch.target_job_id;
  const content = patch.content && validateContent(patch.content);
  const row = { ...fields, ...(content ? { content } : {}) };
  if (Object.keys(row).length === 0) return { updated_at: new Date().toISOString() };

  const saved = await runQuery(() => supabase.from('resumes').update(row).eq('id', id).select('updated_at').maybeSingle());
  if (!saved) throw notFound();
  const updated_at = text(saved.updated_at);
  patchResume(id, { ...fields, ...(content ? { headline: headlineOf(content) } : {}), updated_at });
  return { updated_at };
}

/** Deletes a résumé. If it was the primary one, the most recently edited remaining résumé takes over. */
export async function deleteResume(id: string): Promise<void> {
  assertConfigured();
  const deleted = await runQuery(() => supabase.from('resumes').delete().eq('id', id).select('id, is_primary'));
  myResumes.update((list) => list.filter((r) => r.id !== id));
  await clearDraftsForResume(id);
  if (!deleted?.some((r) => r.is_primary)) return;
  const next = await supabase.from('resumes').select('id').order('updated_at', { ascending: false }).limit(1);
  const nextId = next.data?.[0]?.id;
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
    const { length } = await myResumes.load();
    if (length < FREE_RESUME_LIMIT) return true;
    if (length >= PRO_RESUME_LIMIT) return false;
    return (await runQuery(() => supabase.rpc('is_pro'))) === true;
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
  const userId = await requireUserId();
  try {
    await runQuery(() => supabase.rpc('set_primary_resume', { p_id: id }));
  } catch (err) {
    if (!isMissingFunction(err)) throw err;
    await runQuery(() => supabase.from('resumes').update({ is_primary: false }).eq('user_id', userId).eq('is_primary', true).neq('id', id));
    await runQuery(() => supabase.from('resumes').update({ is_primary: true }).eq('id', id));
  }
  myResumes.update((list) => list.map((r) => ({ ...r, is_primary: r.id === id })));
  myResumes.invalidate();
}
