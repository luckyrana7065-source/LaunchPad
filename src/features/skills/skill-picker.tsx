import { Text } from '@/components/ui/text';

export type PickedSkill = { slug: string; name: string; custom: boolean };

export type SkillPickerProps = {
  value: PickedSkill[];
  onChange: (skills: PickedSkill[]) => void;
  /** Optional role family to suggest first, e.g. 'data'. */
  suggestFamily?: string;
  max?: number; // default 30
};

/**
 * OWNER: components workstream (D). Placeholder until implemented.
 * Searchable chips from public.skills (name + aliases), "Did you mean…",
 * and "+ Add '<text>'" for custom skills (saved later via add_skill RPC).
 */
export function SkillPicker(_props: SkillPickerProps) {
  return <Text muted>Skill picker coming soon</Text>;
}
