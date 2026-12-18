import { skillSlug } from './slug';

export const CUSTOM_SKILL_MAX_LENGTH = 60;

/** Same rule as the add_skill RPC: letters, numbers, spaces and + # . / & ( ) ' - */
const ALLOWED = /^[\p{L}\p{N} +#./&()'-]+$/u;

export type CustomSkillResult =
  | { ok: true; name: string; slug: string }
  | { ok: false; error: string };

/** Trims, collapses whitespace and turns smart quotes (iOS keyboards) into plain ones. */
export function cleanSkillName(raw: string): string {
  return raw.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u2010-\u2014]/g, '-').trim().replace(/\s+/g, ' ');
}

export function validateCustomSkill(raw: string): CustomSkillResult {
  const name = cleanSkillName(raw);
  if (name.length < 1) return { ok: false, error: 'Type a skill name first.' };
  if (name.length > CUSTOM_SKILL_MAX_LENGTH) {
    return { ok: false, error: `Keep it under ${CUSTOM_SKILL_MAX_LENGTH} characters.` };
  }
  if (!ALLOWED.test(name)) {
    const bad = [...new Set([...name].filter((ch) => !ALLOWED.test(ch)))].slice(0, 3).join(' ');
    return { ok: false, error: `Skill names can’t include ${bad}. Use letters, numbers and + # . / & ( ) ' -` };
  }
  const slug = skillSlug(name);
  // The server de-duplicates by slug, which keeps only a-z, 0-9, + # and dots.
  if (!slug) return { ok: false, error: 'Include at least one English letter or number, e.g. “Hindi typing”.' };
  return { ok: true, name, slug };
}
