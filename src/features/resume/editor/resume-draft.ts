import type { ResumeContent, ResumeRow, ResumeTemplate } from '@contracts/resume.ts';
import { clearResumeDraft, decideDraft, hashSnapshot, loadResumeDraft, pruneDraftsOnce, type DraftDecision } from '@/lib/drafts';
import { normalizeContent, normalizeTemplate } from '../content';

/** An unsaved local copy of a résumé, ready for the editor. */
export type RestoredDraft = { content: ResumeContent; template: ResumeTemplate; savedAt: number };

export type OpenedDraft = { decision: Exclude<DraftDecision, 'same'>; draft: RestoredDraft | null };

/** The part of the row the person edits, as the drafts store fingerprints it. */
export function serverSnapshot(row: Pick<ResumeRow, 'content' | 'template'>) {
  return { content: row.content, template: row.template };
}

export function serverHash(row: Pick<ResumeRow, 'content' | 'template'>): string {
  return hashSnapshot(serverSnapshot(row));
}

/**
 * Looks for this person's local draft of the résumé and decides what to do with it.
 * A draft the server already has is deleted. Storage problems mean "no draft": the editor still opens.
 */
export async function openResumeDraft(userId: string | undefined, row: ResumeRow): Promise<OpenedDraft> {
  if (!userId) return { decision: 'none', draft: null };
  await pruneDraftsOnce();
  const stored = await loadResumeDraft(userId, row.id).catch(() => null);
  const decision = decideDraft(stored, { ...serverSnapshot(row), updated_at: row.updated_at });
  if (!stored || decision === 'none') return { decision: 'none', draft: null };
  if (decision === 'same') {
    await clearResumeDraft(userId, row.id);
    return { decision: 'none', draft: null };
  }
  const draft = {
    content: normalizeContent(stored.snapshot.content),
    template: normalizeTemplate(stored.snapshot.template),
    savedAt: stored.savedAt,
  };
  return { decision, draft };
}
