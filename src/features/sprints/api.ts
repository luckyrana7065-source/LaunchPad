import type {
  SkillGap,
  SprintFinishResponse,
  SprintMinutes,
  SprintPrepareResponse,
  SprintQuizResponse,
  SprintStartResponse,
  SprintTaskResponse,
  StreakState,
} from '@contracts/sprint';
import { parseMeta } from '@/features/ai-feedback/api';
import { clearSprintDraft } from '@/lib/drafts';
import { invokeFunction } from '@/lib/functions';
import { withRetry } from '@/lib/retry';
import { createResource } from '@/lib/store/resource';
import { assertConfigured, supabase } from '@/lib/supabase';
import { SprintError, toSprintError } from './errors';
import { indiaDay } from './plan';
import type { Badge, SprintHistoryItem } from './types';

/** Writing a lesson or judging a task takes 5-30 s; allow for a slow network on top. */
const AI_TIMEOUT_MS = 90_000;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<T>('sprint-ai', {
      body,
      timeout: AI_TIMEOUT_MS,
    });
    if (error) throw error;
    if (!data) throw new SprintError('internal_error');
    return data;
  } catch (err) {
    throw await toSprintError(err);
  }
}

// The lesson isn't readable from the database (it holds the quiz answers), so a sprint just
// started is kept here for its screen; after a restart, `start` picks the same sprint up again.
const open = new Map<string, SprintStartResponse>();
export const peekSprint = (id: string) => open.get(id) ?? null;

/** Today's sprint for this skill and length, if it was started or opened in this app session. */
export function peekOpenSprint(skillId: string, minutes: SprintMinutes): SprintStartResponse | null {
  for (const s of open.values()) if (s.skill.id === skillId && s.minutes === minutes && s.lesson) return s;
  return null;
}

// Lessons being written ahead of a tap, by skill and length. Writing one takes up to a minute the
// first time anyone opens that skill and length; after that everyone gets it at once.
const preparing = new Map<string, Promise<void>>();
const prepKey = (skillId: string | undefined, minutes: SprintMinutes) => `${skillId ?? 'top'}:${minutes}`;

/** Writes the lesson in the background so "Start sprint" opens at once. Never starts a sprint; failures are quiet. */
export function prepareSprint(opts: { skillId?: string; minutes: SprintMinutes }): void {
  const key = prepKey(opts.skillId, opts.minutes);
  if (preparing.has(key)) return;
  const job = call<SprintPrepareResponse>({ action: 'prepare', minutes: opts.minutes, ...(opts.skillId ? { skillId: opts.skillId } : {}) }).then(
    () => undefined,
    // Not written (offline, a busy model): "Start" writes it instead, and a later visit tries again.
    () => {
      preparing.delete(key);
    },
  );
  preparing.set(key, job);
}

export async function startSprint(opts: { skillId?: string; minutes: SprintMinutes }): Promise<SprintStartResponse> {
  // A lesson already being written: wait for it rather than paying for (and waiting on) a second copy.
  await preparing.get(prepKey(opts.skillId, opts.minutes));
  const data = await call<SprintStartResponse>({
    action: 'start',
    minutes: opts.minutes,
    ...(opts.skillId ? { skillId: opts.skillId } : {}),
  });
  open.set(data.sprintId, data);
  // Shows as today's open sprint on Home and in the hub.
  if (!data.resumed) {
    const item: SprintHistoryItem = {
      id: data.sprintId,
      skillId: data.skill.id,
      skillName: data.skill.name,
      level: data.level,
      minutes: data.minutes,
      completed: false,
      day: indiaDay(),
    };
    mySprints.update((list) => [item, ...list.filter((s) => s.id !== item.id)]);
  }
  return data;
}

export function submitQuiz(sprintId: string, answers: number[]): Promise<SprintQuizResponse> {
  return call<SprintQuizResponse>({ action: 'quiz', sprintId, answers });
}

export async function submitTask(sprintId: string, answer: string) {
  const data = await call<SprintTaskResponse>({
    action: 'task',
    sprintId,
    answer,
  });
  return { ...data, meta: parseMeta(data.meta) };
}

/** Finishes the sprint: counts the day and may award the badge. Updates the shared streak, badges and history. */
export async function finishSprint(sprintId: string, skill: { id: string; name: string }, minutes: SprintMinutes): Promise<SprintFinishResponse> {
  const data = await call<SprintFinishResponse>({ action: 'finish', sprintId });
  open.delete(sprintId);
  // The next sprint for this skill is the next level: a different lesson to prepare.
  for (const key of [...preparing.keys()]) if (key.startsWith(`${skill.id}:`)) preparing.delete(key);
  await clearSprintDraft(sprintId);
  myStreak.update(() => data.streak);
  myStreak.invalidate();
  if (data.badge) {
    const badge: Badge = {
      skillId: data.badge.id,
      name: data.badge.name,
      earnedAt: new Date().toISOString(),
    };
    myBadges.update((list) => (list.some((b) => b.skillId === badge.skillId) ? list : [badge, ...list]));
    // A badge adds the skill to the profile: it is no longer a gap.
    mySkillGaps.update((list) => list.filter((g) => g.skillId !== skill.id));
  }
  mySprints.update((list) => {
    const before = list.find((s) => s.id === sprintId);
    const done = {
      id: sprintId,
      skillId: skill.id,
      skillName: skill.name,
      level: data.level,
      minutes,
      completed: true,
      day: before?.day ?? data.streak.lastDay ?? '',
    };
    return [done, ...list.filter((s) => s.id !== sprintId)];
  });
  mySprints.invalidate();
  mySkillGaps.invalidate();
  return data;
}

// ---------------------------------------------------------------------------
// Shared, read-only lists (RLS: the person's own rows). Each is updated by finishSprint.
// ---------------------------------------------------------------------------

const EMPTY_STREAK: StreakState = {
  current: 0,
  longest: 0,
  doneToday: false,
  freezeAvailable: true,
  lastDay: null,
};

export function parseStreak(raw: unknown): StreakState {
  const r = (raw ?? {}) as Partial<Record<keyof StreakState, unknown>>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    current: n(r.current),
    longest: n(r.longest),
    doneToday: r.doneToday === true,
    freezeAvailable: r.freezeAvailable !== false,
    lastDay: typeof r.lastDay === 'string' ? r.lastDay : null,
  };
}

async function loadStreak(): Promise<StreakState> {
  assertConfigured();
  return withRetry(async () => {
    const { data, error } = await supabase.rpc('my_streak');
    if (error) throw error;
    return data ? parseStreak(data) : EMPTY_STREAK;
  });
}

type GapRow = {
  skill_id: string;
  name: string;
  from_goal: boolean;
  jobs: number;
  weight: number | string;
};
export const toGap = (r: GapRow): SkillGap => ({
  skillId: r.skill_id,
  name: r.name,
  fromGoal: !!r.from_goal,
  jobs: Number(r.jobs) || 0,
  weight: Number(r.weight) || 0,
});

async function loadSkillGaps(): Promise<SkillGap[]> {
  assertConfigured();
  return withRetry(async () => {
    const { data, error } = await supabase.rpc('my_skill_gaps');
    if (error) throw error;
    return ((data ?? []) as GapRow[]).map(toGap);
  });
}

type BadgeRow = {
  skill_id: string;
  earned_at: string;
  skills: { name: string } | { name: string }[] | null;
};
const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

async function loadBadges(): Promise<Badge[]> {
  assertConfigured();
  return withRetry(async () => {
    const { data, error } = await supabase.from('skill_badges').select('skill_id, earned_at, skills(name)').order('earned_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as BadgeRow[])
      .map((r) => ({
        skillId: r.skill_id,
        name: one(r.skills)?.name ?? '',
        earnedAt: r.earned_at,
      }))
      .filter((b) => b.name);
  });
}

type SprintRow = {
  id: string;
  skill_id: string;
  level: number;
  minutes: number;
  status: string;
  day: string;
  skills: { name: string } | { name: string }[] | null;
};
const HISTORY_LIMIT = 100;

async function loadSprints(): Promise<SprintHistoryItem[]> {
  assertConfigured();
  return withRetry(async () => {
    const { data, error } = await supabase
      .from('skill_sprints')
      .select('id, skill_id, level, minutes, status, day, skills(name)')
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT);
    if (error) throw error;
    return ((data ?? []) as SprintRow[]).map((r) => ({
      id: r.id,
      skillId: r.skill_id,
      skillName: one(r.skills)?.name ?? '',
      level: r.level,
      minutes: (r.minutes === 5 || r.minutes === 20 ? r.minutes : 10) as SprintMinutes,
      completed: r.status === 'completed',
      day: r.day,
    }));
  });
}

/** The time a day the person chose in onboarding (5, 10 or 20 minutes); null if not set. */
async function loadDailyMinutes(): Promise<SprintMinutes | null> {
  assertConfigured();
  const { data, error } = await supabase.from('onboarding_profiles').select('daily_minutes').maybeSingle();
  if (error) throw error;
  const m = (data as { daily_minutes?: number | null } | null)?.daily_minutes;
  return m === 5 || m === 10 || m === 20 ? m : null;
}

export const myStreak = createResource(loadStreak);
export const mySkillGaps = createResource(loadSkillGaps);
export const myBadges = createResource(loadBadges);
export const mySprints = createResource(loadSprints);
export const myDailyMinutes = createResource(loadDailyMinutes, {
  staleMs: 10 * 60_000,
});

/** On sign-out. */
export function clearSprintCaches() {
  open.clear();
  preparing.clear();
  [myStreak, mySkillGaps, myBadges, mySprints, myDailyMinutes].forEach((r) => r.clear());
}
