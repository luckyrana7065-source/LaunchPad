// Fix descriptors for ATS tips: which fix a tip offers, and the pure helpers the
// one-tap actions need (placeholder gaps, skills-group choice, profile links).
// Pure, no React; the panel maps a descriptor to UI with `fixActionKind`.
import { LIMITS, type ResumeContent, type ResumeSkillGroup } from '@contracts/resume.ts';
import { CATALOG_ROWS, EXTRA_ROWS, type SkillKind } from '@contracts/skill-aliases.ts';
import { canonicalSkillKey } from '@contracts/skill-match.ts';
import { placeholderRanges } from '../placeholders';
import type { AtsFixAction, AtsGap, AtsLinkKind, AtsTextField } from './types';

// ---------------------------------------------------------------------------
// Descriptor → action
// ---------------------------------------------------------------------------

/**
 * What tapping a fix does. `add_keyword` and `add_link` change the résumé in place
 * (after the user picks a group or types a link); the rest move to the Edit tab.
 */
export type FixActionKind = 'add_keyword' | 'add_link' | 'fill_placeholder' | 'improve_bullets' | 'write_summary' | 'go_to_section';

export function fixActionKind(fix: AtsFixAction): FixActionKind {
  switch (fix.kind) {
    case 'add_keywords':
      // One keyword is added right here; a list opens Skills with them suggested.
      return fix.keywords.length === 1 ? 'add_keyword' : 'go_to_section';
    case 'add_link':
      return 'add_link';
    case 'fill_placeholder':
      return 'fill_placeholder';
    case 'rewrite_bullets':
      return 'improve_bullets';
    case 'write_summary':
      return 'write_summary';
    case 'edit_section':
      return 'go_to_section';
  }
}

/** The editor section a fix opens. */
export type FixSection = 'contact' | 'summary' | 'experience' | 'projects' | 'education' | 'skills' | 'achievements';

export function fixSection(fix: AtsFixAction): FixSection {
  switch (fix.kind) {
    case 'edit_section':
      return fix.section === 'headline' ? 'summary' : fix.section;
    case 'rewrite_bullets':
      return fix.section;
    case 'write_summary':
      return 'summary';
    case 'add_keywords':
      return 'skills';
    case 'fill_placeholder':
      return fix.field.section;
    case 'add_link':
      return 'contact';
  }
}

/** True when two descriptors point at the same text field. */
export function sameTextField(a: AtsTextField, b: AtsTextField): boolean {
  if (a.section !== b.section) return false;
  if (a.section === 'summary') return true;
  if (a.section === 'achievements') return b.section === 'achievements' && a.index === b.index;
  return (b.section === 'experience' || b.section === 'projects') && a.index === b.index && a.bullet === b.bullet;
}

/** True when tapping the fix changes the résumé without leaving the ATS panel. */
export function fixesInPlace(fix: AtsFixAction): boolean {
  const kind = fixActionKind(fix);
  return kind === 'add_keyword' || kind === 'add_link';
}

// ---------------------------------------------------------------------------
// Placeholders
// ---------------------------------------------------------------------------

const clip = (s: string, n: number) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** The text a field holds, or null when the field no longer exists. */
export function fieldText(resume: ResumeContent, field: AtsTextField): string | null {
  switch (field.section) {
    case 'summary':
      return resume.summary;
    case 'achievements':
      return resume.achievements[field.index] ?? null;
    case 'experience':
    case 'projects':
      return resume[field.section][field.index]?.bullets[field.bullet] ?? null;
  }
}

/** Every "[number]"-style placeholder left in the résumé, in reading order, each with a jump-to fix. */
export function findGaps(resume: ResumeContent): AtsGap[] {
  const fields: AtsTextField[] = [
    { section: 'summary' },
    ...resume.experience.flatMap((x, index) => x.bullets.map((_, bullet) => ({ section: 'experience' as const, index, bullet }))),
    ...resume.projects.flatMap((p, index) => p.bullets.map((_, bullet) => ({ section: 'projects' as const, index, bullet }))),
    ...resume.achievements.map((_, index) => ({ section: 'achievements' as const, index })),
  ];
  const gaps: AtsGap[] = [];
  for (const field of fields) {
    const text = fieldText(resume, field) ?? '';
    for (const r of placeholderRanges(text)) {
      gaps.push({
        placeholder: r.placeholder,
        context: clip(text, 64),
        fix: { kind: 'fill_placeholder', field, placeholder: r.placeholder, start: r.start, end: r.end },
      });
    }
  }
  return gaps;
}

/**
 * Where the placeholder is now. Text may have changed since the report was built:
 * returns the range of the same placeholder if it is still in the field (nearest
 * to the old position), else null.
 */
export function locatePlaceholder(resume: ResumeContent, fix: Extract<AtsFixAction, { kind: 'fill_placeholder' }>): { start: number; end: number } | null {
  const text = fieldText(resume, fix.field);
  if (text === null) return null;
  const same = placeholderRanges(text).filter((r) => r.placeholder === fix.placeholder);
  if (same.length === 0) return null;
  const best = same.reduce((a, b) => (Math.abs(b.start - fix.start) < Math.abs(a.start - fix.start) ? b : a));
  return { start: best.start, end: best.end };
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

const CODE_SKILL = /\b(python|java|javascript|typescript|react|node|kotlin|swift|flutter|android|c\+\+|c#|golang|rust|git|github|html|css|django|flask|spring)\b/i;

/** GitHub for people who write code, LinkedIn for everyone else. */
export function suggestLinkKind(resume: ResumeContent): AtsLinkKind {
  const text = [resume.headline, ...resume.skills.flatMap((g) => g.items), ...resume.projects.map((p) => p.name)].join(' ');
  return CODE_SKILL.test(text) ? 'github' : 'linkedin';
}

/** True when another link can be added (or an empty link row can be filled). */
export function canAddLink(resume: ResumeContent): boolean {
  return resume.contact.links.length < LIMITS.links || resume.contact.links.some((l) => !l.url.trim());
}

export const LINK_SITES: Record<AtsLinkKind, { label: string; host: RegExp; profile: (handle: string) => string }> = {
  linkedin: { label: 'LinkedIn', host: /(^|\.)linkedin\.com$/i, profile: (h) => `https://www.linkedin.com/in/${h}` },
  github: { label: 'GitHub', host: /(^|\.)github\.com$/i, profile: (h) => `https://github.com/${h}` },
};

export type LinkInputResult = { ok: true; label: string; url: string } | { ok: false; error: 'empty' | 'invalid' | 'wrong_site' };

/**
 * Turns what the user typed into a clean profile link. Accepts a full URL, a URL
 * without "https://", or just the username ("asha-verma"). The URL must be on the
 * chosen site, so a LinkedIn link is never saved as "GitHub".
 */
export function profileLinkFromInput(kind: AtsLinkKind, raw: string): LinkInputResult {
  const site = LINK_SITES[kind];
  const input = raw.trim().replace(/^@/, '');
  if (!input) return { ok: false, error: 'empty' };
  if (/\s/.test(input)) return { ok: false, error: 'invalid' };
  // Just a username: letters, digits, dashes, underscores (GitHub and LinkedIn handles).
  if (/^[A-Za-z0-9][A-Za-z0-9_-]{1,99}$/.test(input)) return { ok: true, label: site.label, url: site.profile(input) };
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^https?:\/\//i.test(input)) return { ok: false, error: 'invalid' };
  const withScheme = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  let host: string;
  let path: string;
  try {
    const u = new URL(withScheme);
    host = u.hostname;
    path = u.pathname.replace(/\/+$/, '');
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) return { ok: false, error: 'invalid' };
  if (!site.host.test(host)) return { ok: false, error: 'wrong_site' };
  // "linkedin.com" alone is not a profile.
  if (!path || path === '/in') return { ok: false, error: 'invalid' };
  const url = withScheme.replace(/^http:\/\//i, 'https://').replace(/\/+$/, '');
  if (url.length > LIMITS.textMedium) return { ok: false, error: 'invalid' };
  return { ok: true, label: site.label, url };
}

// ---------------------------------------------------------------------------
// Skills groups
// ---------------------------------------------------------------------------

/** Label for the group a keyword goes into when no group fits. Résumé text, not UI copy. */
export const OTHER_GROUP_LABEL = 'Other skills';

let KINDS: Map<string, SkillKind> | null = null;

/** T (technical / tool) or S (soft skill), when the term is a known skill. */
export function skillKind(term: string): SkillKind | null {
  if (!KINDS) {
    KINDS = new Map();
    for (const [kind, name] of [...CATALOG_ROWS, ...EXTRA_ROWS]) {
      const key = canonicalSkillKey(name);
      if (!KINDS.has(key)) KINDS.set(key, kind);
    }
  }
  return KINDS.get(canonicalSkillKey(term)) ?? null;
}

const SOFT_LABEL = /soft|interpersonal|people|communication|personal|leadership/i;
const OTHER_LABEL = /other|misc|additional/i;

export type GroupChoice = { kind: 'group'; index: number; label: string; count: number; full: boolean } | { kind: 'new'; label: string };

const isFull = (g: ResumeSkillGroup) => g.items.length >= LIMITS.skillsPerGroup;

/**
 * The best skills group for a keyword: the group that already holds the most skills
 * of the same kind (technical or soft), else a group whose name fits ("Soft skills",
 * "Other"), else a new "Other skills" group. Never a full group.
 */
export function suggestSkillGroup(groups: ResumeSkillGroup[], keyword: string): GroupChoice | null {
  const kind = skillKind(keyword);
  const open = groups.map((g, index) => ({ g, index })).filter(({ g }) => !isFull(g));
  const choice = (index: number): GroupChoice => ({ kind: 'group', index, label: groups[index].label, count: groups[index].items.length, full: false });
  if (kind) {
    let best: { index: number; n: number } | null = null;
    for (const { g, index } of open) {
      const n = g.items.filter((s) => skillKind(s) === kind).length;
      if (n > 0 && (!best || n > best.n)) best = { index, n };
    }
    if (best) return choice(best.index);
    // No skill of that kind yet: go by the group's name ("Soft skills" for soft skills, "Tools" for the rest).
    const fits = (label: string) => (kind === 'S' ? SOFT_LABEL.test(label) : !!label.trim() && !SOFT_LABEL.test(label) && !OTHER_LABEL.test(label));
    const byLabel = open.find(({ g }) => fits(g.label));
    if (byLabel) return choice(byLabel.index);
  }
  const other = open.find(({ g }) => OTHER_LABEL.test(g.label));
  if (other) return choice(other.index);
  if (groups.length < LIMITS.skillGroups) return { kind: 'new', label: OTHER_GROUP_LABEL };
  return open.length ? choice(open[open.length - 1].index) : null;
}

/** The choices the "Add to which group?" sheet offers: best fit first, then the other groups, then a new group. */
export function skillGroupChoices(groups: ResumeSkillGroup[], keyword: string): { best: GroupChoice | null; choices: GroupChoice[] } {
  const best = suggestSkillGroup(groups, keyword);
  const all: GroupChoice[] = groups.map((g, index) => ({ kind: 'group', index, label: g.label, count: g.items.length, full: isFull(g) }));
  const hasOther = groups.some((g) => g.label.trim().toLowerCase() === OTHER_GROUP_LABEL.toLowerCase());
  if (groups.length < LIMITS.skillGroups && !hasOther) all.push({ kind: 'new', label: OTHER_GROUP_LABEL });
  const same = (a: GroupChoice, b: GroupChoice) => (a.kind === 'new' ? b.kind === 'new' : b.kind === 'group' && a.index === b.index);
  const choices = best ? [best, ...all.filter((c) => !same(c, best))] : all;
  return { best, choices };
}
