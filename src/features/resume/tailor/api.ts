import type { TailorResponse } from '@contracts/ai-api.ts';
import type { OnboardingFitRow } from '@contracts/candidate.ts';
import type { SkillProgress } from '@contracts/fit-evidence.ts';
import type { ResumeContent, ResumeRow } from '@contracts/resume.ts';
import { getMyJob, isFitUnlocked, peekJobDetail, rescoreJob } from '@/features/jobs/api';
import { myBadges, mySprints } from '@/features/sprints/api';
import { skillProgress } from '@/features/sprints/plan';
import type { UserJobDetail } from '@/features/jobs/types';
import { clearDraftsForResume } from '@/lib/drafts';
import { keepAnswers } from '@/lib/kept-answers';
import { isMissingColumn, runQuery } from '@/lib/query';
import { requireUserId } from '@/lib/session';
import { assertConfigured, supabase } from '@/lib/supabase';
import { canCreateResume, createResume, getResume, myResumes, updateResume } from '../api';
import { loadUserSkills } from '../sources';
import { tailoredTitle } from './apply';

export type TailorContext = {
  detail: UserJobDetail;
  /** The résumé the suggestions are made from: this job's tailored copy if there is one, else the primary. */
  source: ResumeRow;
  /** This job's existing tailored copy, updated in place on save. Null: saving makes a new copy. */
  copy: ResumeRow | null;
  /** False when a new copy is needed but the résumé limit is reached (checked before any AI is spent). */
  canSave: boolean;
  skillNames: string[];
  onboarding: OnboardingFitRow | null;
  /** Skills verified and practised in sprints, as Job Fit counts them. */
  progress: SkillProgress;
};

const FIT_ANSWERS = 'education_level, experience_level, preferred_city, open_to_relocate, remote_preferred';

export async function loadOnboardingFit(): Promise<OnboardingFitRow | null> {
  const uid = await requireUserId();
  const read = (columns: string) => runQuery<OnboardingFitRow | null>(() => supabase.from('onboarding_profiles').select(columns).eq('user_id', uid).maybeSingle());
  // Before the experience_months migration: the level alone.
  return read(`${FIT_ANSWERS}, experience_months`).catch((err: unknown) => {
    if (!isMissingColumn(err)) throw err;
    return read(FIT_ANSWERS);
  });
}

/** Sprint progress for the preview score. Not loaded: none (the preview may then read a little low). */
async function loadProgress(): Promise<SkillProgress> {
  const [badges, history] = await Promise.all([myBadges.load(), mySprints.load()]).catch(() => [[], []] as const);
  return skillProgress([...badges], [...history]);
}

/** This job's tailored copy if there is one, else the main résumé (the list has it first), with its content. */
async function loadSource(jobId: string): Promise<{ source: ResumeRow | null; copy: ResumeRow | null }> {
  const list = await myResumes.load();
  const item = list.find((r) => r.target_job_id === jobId) ?? list[0];
  const source = item ? await getResume(item.id) : null;
  return { source, copy: source?.target_job_id === jobId ? source : null };
}

/**
 * Everything the tailor screen needs, read together: the job, the résumé to start from, the
 * person's skills and onboarding answers. Null `detail` means the job isn't on their list;
 * null `source` means they have no résumé yet.
 */
export async function loadTailorContext(jobId: string): Promise<Omit<TailorContext, 'detail' | 'source'> & { detail: UserJobDetail | null; source: ResumeRow | null }> {
  assertConfigured();
  const cached = peekJobDetail(jobId);
  const [detail, { source, copy }, skills, onboarding, roomForCopy, progress] = await Promise.all([
    cached ?? getMyJob(jobId),
    loadSource(jobId),
    loadUserSkills().catch(() => []),
    loadOnboardingFit().catch(() => null),
    canCreateResume(),
    loadProgress(),
  ]);
  const canSave = copy !== null || (source !== null && roomForCopy);
  return { detail, source, copy, canSave, skillNames: skills.map((s) => s.name), onboarding, progress };
}

/** The AI's suggestions until they are saved, so leaving the screen and coming back shows the same ones at once. */
export const tailorings = keepAnswers<TailorResponse>();
/** The same job and the same version of the résumé. */
export const tailorKey = ({ source, detail }: Pick<TailorContext, 'source' | 'detail'>) => [detail.job.id, source.id, source.updated_at].join(' ');

/**
 * Saves the tailored content as this job's copy (a new résumé, or the existing copy updated),
 * then stores the job's fit against that copy. Returns the copy's id.
 */
export async function saveTailoredResume(args: {
  ctx: Pick<TailorContext, 'source' | 'copy'>;
  job: { id: string; title: string; company_name: string | null };
  content: ResumeContent;
  atsScore: number;
}): Promise<string> {
  const { ctx, job, content, atsScore } = args;
  let id: string;
  if (ctx.copy) {
    id = ctx.copy.id;
    await updateResume(id, { content, ats_score: atsScore });
    // A local draft of the old copy would otherwise offer to bring back the untailored text.
    await clearDraftsForResume(id).catch(() => {});
  } else {
    const row = await createResume({
      content,
      title: tailoredTitle(job),
      template: ctx.source.template,
      target_role_id: ctx.source.target_role_id,
      target_job_id: job.id,
      ats_score: atsScore,
    });
    id = row.id;
  }
  // Best effort: the job screen offers "Re-check fit" if this fails. A job whose fit isn't
  // unlocked yet is left for the person to check: tailoring never spends a Job Fit check.
  if (isFitUnlocked(job.id)) await rescoreJob(job.id, id).catch(() => {});
  return id;
}
