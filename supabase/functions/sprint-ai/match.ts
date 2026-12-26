// What finishing a sprint does to the person's Job Fit (formula 6): a skill practised or verified for
// the first time counts more, so the open jobs that name it are re-scored and saved, and the
// "Sprint done" screen shows the biggest gains. When nothing goes up yet, it shows what verifying
// the skill would do instead (nothing saved). Before and after differ only in this one skill.
import type { CandidateSources } from '../_shared/contracts/candidate.ts';
import type { SkillProgress } from '../_shared/contracts/fit-evidence.ts';
import { computeJobFit } from '../_shared/contracts/job-fit.ts';
import { type JobFitResult, type JobSummary, RESCORE_MAX_JOBS } from '../_shared/contracts/job.ts';
import { canonicalSkillKey, createSkillMatcher } from '../_shared/contracts/skill-match.ts';
import { MATCH_CHANGE_JOBS, type SkillStage, type SprintMatchChange, type SprintMatchJob, stageChangesFit } from '../_shared/contracts/sprint.ts';
import { candidatesFrom, type CandidateRecords, loadCandidateRecords } from '../job-from-screenshot/candidate.ts';
import { groundJob } from '../job-from-screenshot/ground.ts';
import type { CandidateStore, JobStore } from '../job-from-screenshot/store.ts';

/** Open jobs looked at: the newest ones. Of those, at most RESCORE_MAX_JOBS that name the skill are scored. */
export const MATCH_JOBS_LOOKED_AT = 50;

export type MatchStore = JobStore & CandidateStore;

/** True when the job asks for the skill: in its lists, its title or its description, read as Job Fit reads them. */
export function jobNamesSkill(job: Pick<JobSummary, 'title' | 'required_skills' | 'preferred_skills' | 'description_text'>, skill: string): boolean {
  const listed = [...(job.required_skills ?? []), ...(job.preferred_skills ?? [])];
  return createSkillMatcher(listed, [job.title ?? '', job.description_text ?? ''].join('\n')).has(skill);
}

/** The sources as they'd be with this one skill at that stage; every other skill stays as it is. */
export function atStage(src: CandidateSources, skill: string, stage: SkillStage | null): CandidateSources {
  const key = canonicalSkillKey(skill);
  const others = (names: readonly string[]) => names.filter((n) => canonicalSkillKey(n) !== key);
  const progress: SkillProgress = src.progress ?? { verified: [], practised: [] };
  return {
    ...src,
    progress: {
      verified: stage === 'verified' ? [...others(progress.verified), skill] : others(progress.verified),
      practised: stage === 'practised' ? [...others(progress.practised), skill] : others(progress.practised),
    },
  };
}

/** What the match change is worked out from, read before the sprint is marked done (the badge adds the skill to the list). */
export type MatchBefore = { jobs: JobSummary[]; records: CandidateRecords };

/** The newest open jobs that name the skill and everything they're scored against. Null when none does. */
export async function readMatchBefore(store: MatchStore, userId: string, skill: string): Promise<MatchBefore | null> {
  const open = await store.listOpenFitJobs(userId, MATCH_JOBS_LOOKED_AT);
  const jobs = open.filter((j) => jobNamesSkill(j, skill)).slice(0, RESCORE_MAX_JOBS).map(groundJob);
  if (jobs.length === 0) return null;
  return { jobs, records: await loadCandidateRecords(store, userId, jobs.map((j) => j.id)) };
}

type Scored = { job: JobSummary; fit: JobFitResult | null };

function scoreAll(before: MatchBefore, skill: string, stage: SkillStage | null, now: Date): Scored[] {
  const candidateFor = candidatesFrom(before.records, now, (src) => atStage(src, skill, stage));
  return before.jobs.map((job) => {
    const candidate = candidateFor(job.id);
    return { job, fit: candidate ? computeJobFit(job, candidate) : null };
  });
}

/** Jobs whose whole-percent score goes up, largest gain first, then the higher score. */
export function gains(from: Scored[], to: Scored[]): SprintMatchJob[] {
  const out: SprintMatchJob[] = [];
  to.forEach(({ job, fit }, i) => {
    const before = from[i]?.fit?.score;
    const after = fit?.score;
    if (typeof before === 'number' && typeof after === 'number' && Math.round(after) > Math.round(before)) {
      out.push({ jobId: job.id, title: job.title, company: job.company_name, before: Math.round(before), after: Math.round(after) });
    }
  });
  return out.sort((a, b) => b.after - b.before - (a.after - a.before) || b.after - a.after);
}

const change = (kind: SprintMatchChange['kind'], up: SprintMatchJob[]): SprintMatchChange | null =>
  up.length ? { kind, jobs: up.slice(0, MATCH_CHANGE_JOBS), count: up.length } : null;

/**
 * Pure: the match change for a skill going from one stage to another, and the Job Fit results to
 * save (only when the change counts in Job Fit; otherwise none).
 */
export function matchChange(
  before: MatchBefore,
  skill: string,
  from: SkillStage | null,
  to: SkillStage | null,
  now: Date,
): { match: SprintMatchChange | null; save: { jobId: string; fit: JobFitResult | null }[] } {
  const changed = stageChangesFit(from, to);
  const current = scoreAll(before, skill, to, now);
  const save = changed ? current.map(({ job, fit }) => ({ jobId: job.id, fit })) : [];
  const raised = changed ? change('now', gains(scoreAll(before, skill, from, now), current)) : null;
  if (raised || to === 'verified') return { match: raised, save };
  return { match: change('ifVerified', gains(current, scoreAll(before, skill, 'verified', now))), save };
}
