import type { OnboardingAnswers, WorkValue } from '../types';

/** The most answers played back on the "ready" screen; the rest become "+3 more". */
export const READY_MAX = 4;

export type ReadyChoices = { kind: 'roles' | 'skills' | 'values'; labels: string[]; more: number };

/**
 * What to play back once the quiz is saved: the roles they named, else their skills, else what
 * matters to them (always answered). Only ever their own answers.
 */
export function readyChoices(a: OnboardingAnswers, roles: readonly { id: string; title: string }[], valueLabel: (v: WorkValue) => string): ReadyChoices {
  const titles = new Map(roles.map((r) => [r.id, r.title]));
  const named = [...a.interestedRoleIds.flatMap((id) => titles.get(id) ?? []), ...a.customRoles];
  const [kind, all] = named.length
    ? (['roles', named] as const)
    : a.skills.length
      ? (['skills', a.skills.map((s) => s.name)] as const)
      : (['values', a.workValues.map(valueLabel)] as const);
  return { kind, labels: all.slice(0, READY_MAX), more: Math.max(0, all.length - READY_MAX) };
}
