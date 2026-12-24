// The skill test behind "I have this" on a job's skill gap. The sprint-ai function writes and
// scores it; a pass adds the skill on the server. Screens that show skills listen for that here.
import {
  cleanSkillName,
  SKILL_CHECK,
  SKILL_NAME_PATTERN,
  type SkillCheckPrepareResponse,
  type SkillCheckStartResponse,
  type SkillCheckSubmitResponse,
  skillKey,
  uniqueSkills,
} from '@contracts/skill-check';
import { toSprintError } from '@/features/sprints/errors';
import { invokeFunction } from '@/lib/functions';
import { AI_LIMIT_MS, aiTimeLeft } from '@/lib/request';
import { factChanged } from '@/lib/store/resource';
import { assertConfigured } from '@/lib/supabase';
import { addMySkill } from './api';

async function call<T>(body: Record<string, unknown>, timeout = AI_LIMIT_MS): Promise<T> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<T>('sprint-ai', { body, timeout });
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
  factChanged('skills');
  for (const l of listeners) l(skill);
}

// Tests being written in the background, by skill key, and skills already asked for this session.
const preparing = new Map<string, Promise<unknown>>();
const asked = new Set<string>();

/**
 * Asks the server to write tests for a job's missing skills before the person taps "I have this",
 * so the test opens at once. Fire and forget: a failure only means it's written on tap instead.
 */
export function prepareSkillChecks(skills: string[]): void {
  // Names the server would refuse (odd characters, too long) are left to be tried on tap.
  const valid = skills.map(cleanSkillName).filter((s) => s.length <= SKILL_CHECK.skillMaxChars && SKILL_NAME_PATTERN.test(s));
  const fresh = uniqueSkills(valid)
    .map((s) => [skillKey(s), s] as const)
    .filter(([key]) => !asked.has(key))
    .slice(0, SKILL_CHECK.prepareMax);
  if (!fresh.length) return;
  for (const [key] of fresh) asked.add(key);
  const job = call<SkillCheckPrepareResponse>({ action: 'check_prepare', skills: fresh.map(([, name]) => name) }).catch(() => {
    // Let a later screen try these again.
    for (const [key] of fresh) asked.delete(key);
  });
  for (const [key] of fresh) preparing.set(key, job);
  void job.finally(() => {
    for (const [key] of fresh) if (preparing.get(key) === job) preparing.delete(key);
  });
}

/** For tests. */
export function resetSkillCheckPrep(): void {
  preparing.clear();
  asked.clear();
}

export async function startSkillCheck(skill: string): Promise<SkillCheckStartResponse> {
  // Already being written in the background: wait for it rather than writing a second copy.
  const since = Date.now();
  await preparing.get(skillKey(skill))?.catch(() => {});
  const res = await call<SkillCheckStartResponse>({ action: 'check_start', skill }, aiTimeLeft(since));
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
