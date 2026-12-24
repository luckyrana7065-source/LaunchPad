import { yearsOfExperience } from '@contracts/resume-text.ts';
import type { ResumeContent, ResumeRow } from '@contracts/resume.ts';
import { scoreResume } from './ats/score';
import type { AtsReport } from './ats/types';
import type { TargetKeywords } from './sources';

/**
 * The one way a résumé's ATS score is computed: the editor, résumé creation and the
 * list all call this with the same target keywords, so the list and the editor
 * always show the same number for the same résumé.
 */
export function atsReportFor(content: ResumeContent, targetKeywords: string[]): AtsReport {
  return scoreResume(content, { targetKeywords, yearsExperience: yearsOfExperience(content) });
}

type Target = { roleId: string | null; jobId: string | null };
export type LoadKeywords = (target: Target) => Promise<Pick<TargetKeywords, 'keywords'>>;

/**
 * The score the editor would save for this content and target. Null when the
 * keywords could not be loaded: a score without them would be wrong and change later.
 */
export async function computeAtsScore(content: ResumeContent, target: Target, load: LoadKeywords): Promise<number | null> {
  if (!target.roleId && !target.jobId) return atsReportFor(content, []).score;
  try {
    const { keywords } = await load(target);
    return atsReportFor(content, keywords).score;
  } catch {
    return null;
  }
}

/**
 * Scores every row that has no saved score yet (made before scores were saved at
 * creation, or saved while offline). Keywords are fetched once per role/job.
 * Saves each new score with `save`; a failed save still returns the score, so the
 * list can show it and try again next time.
 */
export async function backfillAtsScores(
  rows: Pick<ResumeRow, 'id' | 'ats_score' | 'target_role_id' | 'target_job_id'>[],
  deps: { content: (id: string) => Promise<ResumeContent>; load: LoadKeywords; save: (id: string, score: number) => Promise<unknown> },
): Promise<Record<string, number>> {
  const cache = new Map<string, Promise<Pick<TargetKeywords, 'keywords'>>>();
  const load: LoadKeywords = (target) => {
    const key = `${target.roleId ?? ''}|${target.jobId ?? ''}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = deps.load(target);
      cache.set(key, hit);
    }
    return hit;
  };
  const out: Record<string, number> = {};
  await Promise.all(
    rows
      .filter((r) => r.ats_score === null)
      .map(async (r) => {
        const content = await deps.content(r.id).catch(() => null);
        const score = content && (await computeAtsScore(content, { roleId: r.target_role_id, jobId: r.target_job_id }, load));
        if (score === null) return;
        out[r.id] = score;
        await deps.save(r.id, score).catch(() => {});
      }),
  );
  return out;
}
