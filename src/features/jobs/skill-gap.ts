import type { JobFitResult } from '@contracts/job';

export type GapSkill = { name: string; required: boolean };

/** Enough to act on today; the full lists stay in the Skills card above. */
export const MAX_GAP_SKILLS = 6;

/** The skills to close first: missing must-haves, then missing nice-to-haves. */
export function gapSkills(fit: JobFitResult | null): GapSkill[] {
  if (!fit) return [];
  return [
    ...fit.missingRequiredSkills.map((name) => ({ name, required: true })),
    ...fit.missingPreferredSkills.map((name) => ({ name, required: false })),
  ].slice(0, MAX_GAP_SKILLS);
}

/** Free beginner lessons for a skill, until daily skill sprints (Phase 4) teach it in the app. */
export function learnUrl(skill: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${skill.trim()} tutorial for beginners`)}`;
}
