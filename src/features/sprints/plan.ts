import type { SkillProgress } from '@contracts/fit-evidence';
import { nextLevel, type SkillGap, type SkillStage, skillStage, type SprintMinutes, type StreakState } from '@contracts/sprint';
import { daysFromToday } from '@/features/jobs/dates';
import { upcomingEvent } from '@/features/jobs/tracker';
import type { JobListItem } from '@/features/jobs/types';
import type { Badge, SprintHistoryItem } from './types';

const IST_OFFSET_MS = 330 * 60 * 1000;
/** The calendar day in India (YYYY-MM-DD), the same day the server counts streaks by. */
export function indiaDay(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * What a streak saved earlier means today: yesterday's still stands, but today's sprint isn't done.
 * An older one may have been saved by the free day or broken: undefined until the server says.
 */
export function streakToday(streak: StreakState, now: Date = new Date()): StreakState | undefined {
  const { lastDay } = streak;
  if (!lastDay || lastDay === indiaDay(now)) return streak;
  return lastDay === indiaDay(new Date(now.getTime() - 24 * 60 * 60 * 1000)) ? { ...streak, doneToday: false } : undefined;
}

export const DEFAULT_MINUTES: SprintMinutes = 10;

/** The level the next sprint for this skill will be at (one above the highest finished). */
export function levelFor(skillId: string, history: SprintHistoryItem[]): number {
  return nextLevel(history.filter((s) => s.skillId === skillId && s.completed).map((s) => s.level));
}

/**
 * Today's unfinished sprint, if any: starting it again (same skill, level and length) picks it up
 * where it was left, at no cost. One that is behind a finished one of the same level isn't open.
 */
export function openSprintToday(history: SprintHistoryItem[], today: string = indiaDay()): SprintHistoryItem | null {
  return history.find((s) => !s.completed && s.day === today && s.level === levelFor(s.skillId, history)) ?? null;
}

export type SkillChoice = {
  skillId: string;
  name: string;
  level: number;
  gap: SkillGap | null;
};

/** What to suggest: today's open sprint first, then the top gap without a badge. */
export function suggestedSkill(gaps: SkillGap[], badges: Badge[], history: SprintHistoryItem[], today: string = indiaDay()): SkillChoice | null {
  const open = openSprintToday(history, today);
  if (open)
    return {
      skillId: open.skillId,
      name: open.skillName,
      level: open.level,
      gap: gaps.find((g) => g.skillId === open.skillId) ?? null,
    };
  const earned = new Set(badges.map((b) => b.skillId));
  const gap = gaps.find((g) => !earned.has(g.skillId));
  return gap
    ? {
        skillId: gap.skillId,
        name: gap.name,
        level: levelFor(gap.skillId, history),
        gap,
      }
    : null;
}

/** A skill the person has finished a sprint for (or holds the badge of), with how far they got. */
export type SkillStageItem = { skillId: string; name: string; stage: SkillStage };

/** Each such skill, most recently worked on first; badges with no sprint in the history come last. */
export function skillStages(badges: Badge[], history: SprintHistoryItem[]): SkillStageItem[] {
  const verified = new Set(badges.map((b) => b.skillId));
  const order: { skillId: string; name: string }[] = [];
  const levels = new Map<string, number[]>();
  for (const s of history) {
    if (!s.completed || !s.skillName) continue;
    if (!levels.has(s.skillId)) {
      levels.set(s.skillId, []);
      order.push({ skillId: s.skillId, name: s.skillName });
    }
    levels.get(s.skillId)!.push(s.level);
  }
  for (const b of badges) if (!levels.has(b.skillId) && b.name) order.push({ skillId: b.skillId, name: b.name });
  return order.flatMap(({ skillId, name }) => {
    const stage = skillStage(levels.get(skillId) ?? [], verified.has(skillId));
    return stage ? [{ skillId, name, stage }] : [];
  });
}

/** The same as names, as Job Fit reads them (formula 6), for scores worked out on the phone. */
export function skillProgress(badges: Badge[], history: SprintHistoryItem[]): SkillProgress {
  const stages = skillStages(badges, history);
  const named = (stage: SkillStage) => stages.filter((s) => s.stage === stage).map((s) => s.name);
  return { verified: named('verified'), practised: named('practised') };
}

/** Why a skill is suggested, as an i18n key and its count. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, '');

/** The person's biggest gap among the skills a job is missing (by name), or null when none match. */
export function skillForJob(gaps: SkillGap[], missing: string[]): SkillGap | null {
  const wanted = new Set(missing.map(norm).filter(Boolean));
  return gaps.find((g) => wanted.has(norm(g.name))) ?? null;
}

export function reasonFor(gap: SkillGap | null): {
  key: 'reason.goalAndJobs' | 'reason.jobs' | 'reason.goal' | 'reason.picked';
  count: number;
} {
  if (!gap) return { key: 'reason.picked', count: 0 };
  if (gap.fromGoal && gap.jobs > 0) return { key: 'reason.goalAndJobs', count: gap.jobs };
  if (gap.jobs > 0) return { key: 'reason.jobs', count: gap.jobs };
  return { key: 'reason.goal', count: 0 };
}

// ---------------------------------------------------------------------------
// Home's "next step": the one thing most worth doing now.
// ---------------------------------------------------------------------------

export type NextStep =
  | { kind: 'resume' }
  | {
      kind: 'interview';
      jobId: string;
      title: string;
      company: string | null;
      at: string;
    }
  | { kind: 'deadline'; jobId: string; title: string; company: string | null; at: string }
  | { kind: 'followUp'; jobId: string; title: string; company: string | null }
  | {
      kind: 'sprint';
      skill: SkillChoice | null;
      minutes: SprintMinutes;
      resume: boolean;
    }
  | { kind: 'scan' }
  | { kind: 'done' };

export type Moment = { jobId: string; title: string; company: string | null; at: string };

export type NextStepInput = {
  /** null: not loaded (then it isn't used to decide). */
  resumeCount: number | null;
  jobCount: number | null;
  /** The soonest interview still to come, on an open application. */
  interview: Moment | null;
  /** The earliest follow-up, on an open application. */
  followUp: Moment | null;
  /** The soonest last day to apply, for a job that is only saved. */
  deadline: Moment | null;
  streak: StreakState | null;
  skill: SkillChoice | null;
  minutes: SprintMinutes;
  hasOpenSprint: boolean;
  now?: Date;
};

const INTERVIEW_SOON_MS = 3 * 24 * 60 * 60 * 1000;
/** Today, tomorrow or the day after: `at` is the end of the last day. */
const DEADLINE_SOON_DAYS = 2;

/**
 * In order: a résumé (everything else needs it), an interview in the next 3 days (practise for it),
 * a saved job about to stop taking applications (it can't be done later), a follow-up that is due, today's sprint, a first job, else nothing left for today.
 */
export function nextStep(i: NextStepInput): NextStep {
  const now = (i.now ?? new Date()).getTime();
  if (i.resumeCount === 0) return { kind: 'resume' };
  const iv = i.interview;
  if (iv) {
    const ms = Date.parse(iv.at) - now;
    if (ms >= 0 && ms <= INTERVIEW_SOON_MS) return { kind: 'interview', jobId: iv.jobId, title: iv.title, company: iv.company, at: iv.at };
  }
  const dl = i.deadline;
  if (dl) {
    const days = daysFromToday(new Date(dl.at), new Date(now));
    if (days >= 0 && days <= DEADLINE_SOON_DAYS) return { kind: 'deadline', jobId: dl.jobId, title: dl.title, company: dl.company, at: dl.at };
  }
  const fu = i.followUp;
  if (fu && Date.parse(fu.at) <= now) return { kind: 'followUp', jobId: fu.jobId, title: fu.title, company: fu.company };
  if (i.streak && (!i.streak.doneToday || i.hasOpenSprint)) return { kind: 'sprint', skill: i.skill, minutes: i.minutes, resume: i.hasOpenSprint };
  if (i.jobCount === 0) return { kind: 'scan' };
  return i.streak ? { kind: 'done' } : { kind: 'sprint', skill: i.skill, minutes: i.minutes, resume: false };
}

/** The soonest interview, follow-up and last day to apply across open applications (each on its own). */
export function jobMoments(jobs: JobListItem[], now: Date = new Date()): { interview: Moment | null; followUp: Moment | null; deadline: Moment | null } {
  const none = { interviewDates: [], nextFollowupAt: null, deadline: null };
  const soonest = (only: (j: JobListItem) => Partial<JobListItem>) =>
    jobs.reduce<Moment | null>((best, j) => {
      const event = upcomingEvent({ ...j, ...none, ...only(j) }, now);
      if (!event || (best && Date.parse(best.at) <= Date.parse(event.at))) return best;
      return { jobId: j.jobId, title: j.title, company: j.company, at: event.at };
    }, null);
  return {
    interview: soonest((j) => ({ interviewDates: j.interviewDates })),
    followUp: soonest((j) => ({ nextFollowupAt: j.nextFollowupAt })),
    deadline: soonest((j) => ({ deadline: j.deadline })),
  };
}
