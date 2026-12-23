import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

/**
 * Local drafts: rough notes not yet turned into a résumé, and résumé edits not yet saved to the server.
 * AsyncStorage on phones (inside the app's own storage), localStorage on web.
 *
 * Every key carries the user id, and every value repeats it, so one account never reads another's
 * drafts on a shared phone. Drafts survive sign-out (see docs/offline-drafts.md), expire after
 * 30 days, and are deleted with the account. Anything unreadable is dropped, never shown.
 */

export const DRAFT_PREFIX = 'launchpad.drafts.v1';
/** Drafts older than this are deleted: the person has moved on, and old copies shouldn't linger. */
export const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Largest stored value, in characters. A full résumé is well under this. */
export const MAX_DRAFT_CHARS = 200_000;
/** The rough-notes box allows 12,000 characters; leave room in case that grows a little. */
export const MAX_NOTES_CHARS = 20_000;

const savedAt = z.number().int().nonnegative();

export const NotesDraftSchema = z.object({
  kind: z.literal('notes'),
  userId: z.string().min(1),
  savedAt,
  text: z.string().min(1).max(MAX_NOTES_CHARS),
});
export type NotesDraft = z.infer<typeof NotesDraftSchema>;

/**
 * A résumé edit not yet on the server. `base*` describe the server copy the edit started from,
 * so opening the résumé later can tell "only this phone changed" from "it changed elsewhere too".
 * `snapshot.content` is checked as an object here; the editor normalises it to the résumé contract.
 */
export const ResumeDraftSchema = z.object({
  kind: z.literal('resume'),
  userId: z.string().min(1),
  resumeId: z.string().min(1),
  savedAt,
  baseUpdatedAt: z.string(),
  baseHash: z.string(),
  snapshot: z.object({
    content: z.record(z.string(), z.unknown()),
    template: z.string(),
  }),
});
export type ResumeDraft = z.infer<typeof ResumeDraftSchema>;

/** Notes on a job application not yet on the server. `base` is the server's text they started from. */
export const JobNotesDraftSchema = z.object({
  kind: z.literal('jobNotes'),
  userId: z.string().min(1),
  jobId: z.string().min(1),
  savedAt,
  // Empty is a real edit here: the person deleted their notes.
  text: z.string().max(MAX_NOTES_CHARS),
  base: z.string().max(MAX_NOTES_CHARS),
});
export type JobNotesDraft = z.infer<typeof JobNotesDraftSchema>;

const AnyDraftSchema = z.discriminatedUnion('kind', [NotesDraftSchema, ResumeDraftSchema, JobNotesDraftSchema]);

export function notesKey(userId: string): string {
  return `${DRAFT_PREFIX}:${userId}:notes`;
}

export function resumeKey(userId: string, resumeId: string): string {
  return `${DRAFT_PREFIX}:${userId}:resume:${resumeId}`;
}

export function jobNotesKey(userId: string, jobId: string): string {
  return `${DRAFT_PREFIX}:${userId}:job-notes:${jobId}`;
}

function userPrefix(userId: string): string {
  return `${DRAFT_PREFIX}:${userId}:`;
}

/** Parses a stored value; null when missing, too big, corrupt, expired or not the expected owner and kind. */
function parse<T extends z.ZodType>(schema: T, raw: string | null, now: number): z.infer<T> | null {
  if (!raw || raw.length > MAX_DRAFT_CHARS) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return null;
  const at = (parsed.data as { savedAt: number }).savedAt;
  // A time in the future means a broken clock or a tampered value: drop it rather than keep it forever.
  if (now - at > DRAFT_TTL_MS || at - now > DRAFT_TTL_MS) return null;
  return parsed.data;
}

async function read<T extends z.ZodType>(key: string, schema: T, now: number, owner: (d: z.infer<T>) => boolean): Promise<z.infer<T> | null> {
  const raw = await AsyncStorage.getItem(key).catch(() => null);
  if (raw === null) return null;
  const draft = parse(schema, raw, now);
  if (draft && owner(draft)) return draft;
  await AsyncStorage.removeItem(key).catch(() => {});
  return null;
}

/** Writes a value if it fits. Returns false when it was too big or storage failed, so callers can say "not saved". */
async function write(key: string, value: unknown): Promise<boolean> {
  const raw = JSON.stringify(value);
  if (raw.length > MAX_DRAFT_CHARS) return false;
  try {
    await AsyncStorage.setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

// ---------- Rough notes ----------

/** Saves the notes box. Blank text deletes the draft instead. */
export async function saveNotesDraft(userId: string, text: string, now = Date.now()): Promise<boolean> {
  if (!text.trim()) {
    await clearNotesDraft(userId);
    return true;
  }
  if (text.length > MAX_NOTES_CHARS) return false;
  const draft: NotesDraft = { kind: 'notes', userId, savedAt: now, text };
  return write(notesKey(userId), draft);
}

export function loadNotesDraft(userId: string, now = Date.now()): Promise<NotesDraft | null> {
  return read(notesKey(userId), NotesDraftSchema, now, (d) => d.userId === userId);
}

export async function clearNotesDraft(userId: string): Promise<void> {
  await AsyncStorage.removeItem(notesKey(userId)).catch(() => {});
}

// ---------- Résumé edits ----------

export type ResumeDraftInput = Omit<ResumeDraft, 'kind' | 'userId' | 'resumeId' | 'savedAt'>;

export function saveResumeDraft(userId: string, resumeId: string, input: ResumeDraftInput, now = Date.now()): Promise<boolean> {
  const draft: ResumeDraft = { kind: 'resume', userId, resumeId, savedAt: now, ...input };
  return write(resumeKey(userId, resumeId), draft);
}

export function loadResumeDraft(userId: string, resumeId: string, now = Date.now()): Promise<ResumeDraft | null> {
  return read(resumeKey(userId, resumeId), ResumeDraftSchema, now, (d) => d.userId === userId && d.resumeId === resumeId);
}

export async function clearResumeDraft(userId: string, resumeId: string): Promise<void> {
  await AsyncStorage.removeItem(resumeKey(userId, resumeId)).catch(() => {});
}

// ---------- Notes on a job ----------

export function saveJobNotesDraft(userId: string, jobId: string, text: string, base: string, now = Date.now()): Promise<boolean> {
  const draft: JobNotesDraft = { kind: 'jobNotes', userId, jobId, savedAt: now, text, base };
  return write(jobNotesKey(userId, jobId), draft);
}

export function loadJobNotesDraft(userId: string, jobId: string, now = Date.now()): Promise<JobNotesDraft | null> {
  return read(jobNotesKey(userId, jobId), JobNotesDraftSchema, now, (d) => d.userId === userId && d.jobId === jobId);
}

export async function clearJobNotesDraft(userId: string, jobId: string): Promise<void> {
  await AsyncStorage.removeItem(jobNotesKey(userId, jobId)).catch(() => {});
}

// ---------- Housekeeping ----------

async function draftKeys(): Promise<string[]> {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  return keys.filter((k) => k.startsWith(`${DRAFT_PREFIX}:`));
}

/** Half-typed mock-interview answers: `interview-answer:<sessionId>:<index>`, removed once feedback arrives. */
export const INTERVIEW_DRAFT_PREFIX = 'interview-answer';
export const interviewDraftKey = (sessionId: string, index: number) => `${INTERVIEW_DRAFT_PREFIX}:${sessionId}:${index}`;

async function interviewDraftKeys(sessionId?: string): Promise<string[]> {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  const prefix = sessionId ? `${INTERVIEW_DRAFT_PREFIX}:${sessionId}:` : `${INTERVIEW_DRAFT_PREFIX}:`;
  return keys.filter((k) => k.startsWith(prefix));
}

/** Deletes the unsent answers of one practice round: when the round is deleted. */
export async function clearInterviewDrafts(sessionId: string): Promise<void> {
  const keys = await interviewDraftKeys(sessionId);
  if (keys.length) await AsyncStorage.multiRemove(keys).catch(() => {});
}

/** A half-typed skill-sprint task answer: `sprint-task:<sprintId>`, removed once the sprint is finished. */
export const SPRINT_DRAFT_PREFIX = 'sprint-task';
export const sprintDraftKey = (sprintId: string) => `${SPRINT_DRAFT_PREFIX}:${sprintId}`;

export async function clearSprintDraft(sprintId: string): Promise<void> {
  await AsyncStorage.removeItem(sprintDraftKey(sprintId)).catch(() => {});
}

async function sprintDraftKeys(): Promise<string[]> {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  return keys.filter((k) => k.startsWith(`${SPRINT_DRAFT_PREFIX}:`));
}

/**
 * Deletes every draft of one person: on "Delete my account". Interview answers aren't keyed by
 * person, so all of them on this phone go too (sprint task answers likewise); what they belong to is deleted with the account.
 */
export async function clearUserDrafts(userId: string): Promise<void> {
  const keys = [...(await draftKeys()).filter((k) => k.startsWith(userPrefix(userId))), ...(await interviewDraftKeys()), ...(await sprintDraftKeys())];
  if (keys.length) await AsyncStorage.multiRemove(keys).catch(() => {});
}

/** Deletes the local copy of a résumé that was deleted, whoever's draft it was (ids are unique). */
export async function clearDraftsForResume(resumeId: string): Promise<void> {
  const keys = (await draftKeys()).filter((k) => k.endsWith(`:resume:${resumeId}`));
  if (keys.length) await AsyncStorage.multiRemove(keys).catch(() => {});
}

/** Deletes expired, oversized and unreadable drafts of every account on this phone. Returns how many went. */
export async function pruneDrafts(now = Date.now()): Promise<number> {
  const keys = await draftKeys();
  if (!keys.length) return 0;
  const pairs = await AsyncStorage.multiGet(keys).catch(() => [] as readonly (readonly [string, string | null])[]);
  const drop = pairs
    .filter(([key, raw]) => {
      const draft = parse(AnyDraftSchema, raw, now);
      // The value must belong to the user in its key, so a value copied under another key is dropped too.
      return !draft || !key.startsWith(userPrefix(draft.userId));
    })
    .map(([key]) => key);
  if (drop.length) await AsyncStorage.multiRemove(drop).catch(() => {});
  return drop.length;
}

let pruned: Promise<number> | null = null;

/** Prunes once per app run, the first time drafts are used. Never throws. */
export function pruneDraftsOnce(): Promise<number> {
  pruned ??= pruneDrafts().catch(() => 0);
  return pruned;
}

export function resetDraftsForTests(): void {
  pruned = null;
}
