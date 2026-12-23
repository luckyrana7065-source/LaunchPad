// The skill test behind "I have this" on a job's skill gap. The sprint-ai function writes and
// scores it; a pass adds the skill on the server. Screens that show skills listen for that here.
import type { SkillCheckStartResponse, SkillCheckSubmitResponse } from '@contracts/skill-check';
import { toSprintError } from '@/features/sprints/errors';
import { mySkillGaps } from '@/features/sprints/api';
import { invokeFunction } from '@/lib/functions';
import { assertConfigured } from '@/lib/supabase';
import { addMySkill } from './api';

/** Writing a new test takes 10-30 s; allow for a slow network on top. */
const TIMEOUT_MS = 90_000;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<T>('sprint-ai', { body, timeout: TIMEOUT_MS });
    if (error) throw error;
    if (!data) throw new Error('empty response');
    return data;
  } catch (err) {
    throw await toSprintError(err);
  }
}

type Listener = (skill: string) => void;
const listeners = new Set<Listener>();

/** Called with the skill's name each time one is added through a test (the job screen re-checks fit). */
export function onSkillVerified(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function added(skill: string) {
  mySkillGaps.invalidate();
  for (const l of listeners) l(skill);
}

export async function startSkillCheck(skill: string): Promise<SkillCheckStartResponse> {
  const res = await call<SkillCheckStartResponse>({ action: 'check_start', skill });
  if (res.status === 'passed') added(res.skill);
  return res;
}

export async function submitSkillCheck(attemptId: string, skill: string, answers: number[]): Promise<SkillCheckSubmitResponse> {
  const res = await call<SkillCheckSubmitResponse>({ action: 'check_submit', attemptId, answers });
  if (res.passed) added(skill);
  return res;
}

/** For a skill a quiz can't check (a licence, a vehicle): the person adds it themselves. */
export async function addUntestableSkill(skill: string): Promise<void> {
  await addMySkill(skill);
  added(skill);
}
