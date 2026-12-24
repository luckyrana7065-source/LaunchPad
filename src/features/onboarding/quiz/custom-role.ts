import { cleanSkillName } from '@/features/skills/custom-skill';
import { LIMITS } from './schema';

/** Letters in any script (with their vowel signs and accents), numbers, spaces and + # . / & ( ) ' - */
const ALLOWED = /^[\p{L}\p{M}\p{N} +#./&()'-]+$/u;
const HAS_LETTER = /\p{L}/u;

export type CustomRoleProblem = 'short' | 'long' | 'chars' | 'noLetters' | 'duplicate' | 'full';

/** Trims, collapses spaces and turns smart quotes into plain ones, as for custom skills. */
export const cleanCustomRole = cleanSkillName;

/** Why a typed role can't be added, or null when it can. */
export function customRoleProblem(name: string, current: { customRoles: string[]; interestedRoleIds: string[] }): CustomRoleProblem | null {
  if (name.length < LIMITS.customRoleMin) return 'short';
  if (name.length > LIMITS.customRoleMax) return 'long';
  if (!ALLOWED.test(name)) return 'chars';
  if (!HAS_LETTER.test(name)) return 'noLetters';
  if (current.customRoles.some((r) => r.toLowerCase() === name.toLowerCase())) return 'duplicate';
  if (current.customRoles.length >= LIMITS.customRoles || current.customRoles.length + current.interestedRoleIds.length >= LIMITS.roles) {
    return 'full';
  }
  return null;
}

/** A catalogue role whose title is the typed text (ignoring case and spacing), so we pick it instead. */
export function matchingCatalogRole<R extends { id: string; title: string }>(name: string, roles: readonly R[]): R | undefined {
  const key = name.toLowerCase().replace(/\s+/g, ' ');
  return roles.find((r) => r.title.toLowerCase().replace(/\s+/g, ' ') === key);
}

export type OwnRole =
  | { kind: 'empty' }
  /** New: saved in their own words. */
  | { kind: 'add'; name: string }
  /** It's on our list after all, so we pick that one: it comes with skills and salaries. */
  | { kind: 'pick'; id: string }
  | { kind: 'problem'; problem: CustomRoleProblem };

/** What adding the typed text would do. */
export function resolveOwnRole(
  text: string,
  roles: readonly { id: string; title: string }[],
  current: { customRoles: string[]; interestedRoleIds: string[] },
): OwnRole {
  const name = cleanCustomRole(text);
  if (!name) return { kind: 'empty' };
  const listed = matchingCatalogRole(name, roles);
  if (!listed) {
    const problem = customRoleProblem(name, current);
    return problem ? { kind: 'problem', problem } : { kind: 'add', name };
  }
  if (current.interestedRoleIds.includes(listed.id)) return { kind: 'problem', problem: 'duplicate' };
  if (current.customRoles.length + current.interestedRoleIds.length >= LIMITS.roles) return { kind: 'problem', problem: 'full' };
  return { kind: 'pick', id: listed.id };
}

/** Roles on our list, in any field, that look like what they're typing. Not the ones already picked. */
export function similarRoles<R extends { id: string; title: string }>(text: string, roles: readonly R[], pickedIds: readonly string[], max = 2): R[] {
  const key = cleanCustomRole(text).toLowerCase();
  if (key.length < LIMITS.customRoleMin) return [];
  return roles.filter((r) => r.title.toLowerCase().includes(key) && !pickedIds.includes(r.id)).slice(0, max);
}
