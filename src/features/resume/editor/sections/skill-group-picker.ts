import { LIMITS, type ResumeSkillGroup } from '@contracts/resume.ts';

export type SkillGroupOption = {
  index: number;
  /** The group's name, or null when it has none yet (the screen shows "Skill group N"). */
  label: string | null;
  /** A few of its skills, so groups with similar names can be told apart. */
  preview: string;
  full: boolean;
};

/** The groups a suggested skill can go into, in résumé order; full ones are listed but can't be picked. */
export function skillGroupOptions(groups: ResumeSkillGroup[]): SkillGroupOption[] {
  return groups.map((g, index) => ({
    index,
    label: g.label.trim() || null,
    preview: g.items.slice(0, 3).join(', ') + (g.items.length > 3 ? '…' : ''),
    full: g.items.length >= LIMITS.skillsPerGroup,
  }));
}

/** Whether a new group can still be made for the skill. */
export function canAddSkillGroup(groups: ResumeSkillGroup[]): boolean {
  return groups.length < LIMITS.skillGroups;
}
