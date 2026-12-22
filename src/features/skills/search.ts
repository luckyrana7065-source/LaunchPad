import { skillSlug } from './slug';

/** One approved skill from public.skills. Aliases are stored in slug form. */
export type SkillEntry = {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  aliases: string[];
};

/** Lower tier = better match. */
export const MatchTier = { Exact: 0, Prefix: 1, WordPrefix: 2, Substring: 3 } as const;
export type MatchTierValue = (typeof MatchTier)[keyof typeof MatchTier];

export type SkillMatch = { skill: SkillEntry; tier: MatchTierValue };

/**
 * Widely held skills among Indian students and early-career job seekers.
 * Used only to break ties and to order suggestions; rows that don't exist in
 * the catalog are simply ignored.
 */
export const POPULAR_SKILL_SLUGS = [
  'communication',
  'ms-excel',
  'excel',
  'python',
  'sql',
  'java',
  'javascript',
  'c++',
  'c',
  'html',
  'css',
  'react',
  'data-analysis',
  'power-bi',
  'machine-learning',
  'teamwork',
  'problem-solving',
  'public-speaking',
  'english',
  'ms-word',
  'powerpoint',
  'canva',
  'figma',
  'digital-marketing',
  'content-writing',
  'sales',
  'customer-service',
  'tally',
  'accounting',
  'git',
  'node.js',
  'android-development',
  'ui-ux-design',
  'graphic-design',
  'video-editing',
  'leadership',
  'time-management',
  'project-management',
  'aws',
  'tableau',
  'statistics',
  'prompt-engineering',
];
const POPULARITY = new Map(POPULAR_SKILL_SLUGS.map((s, i) => [s, i]));

export function popularityRank(skill: SkillEntry): number {
  let best = POPULARITY.get(skill.slug) ?? Number.MAX_SAFE_INTEGER;
  for (const a of skill.aliases) best = Math.min(best, POPULARITY.get(a) ?? best);
  return best;
}

/** Lowercases, trims and collapses whitespace. */
export function normalizeQuery(q: string): string {
  return q.trim().replace(/\s+/g, ' ').toLowerCase();
}

function words(s: string): string[] {
  return s.split(/[^\p{L}\p{N}+#]+/u).filter(Boolean);
}

/** Best tier for one skill, or null if it doesn't match at all. */
export function matchTier(skill: SkillEntry, query: string): MatchTierValue | null {
  const q = normalizeQuery(query);
  if (!q) return null;
  const qs = skillSlug(q);
  const name = skill.name.toLowerCase();

  if ((qs && (skill.slug === qs || skill.aliases.includes(qs))) || name === q) return MatchTier.Exact;
  if (name.startsWith(q) || (qs && (skill.slug.startsWith(qs) || skill.aliases.some((a) => a.startsWith(qs))))) {
    return MatchTier.Prefix;
  }
  const qWords = words(q);
  if (qWords.length > 0) {
    const nameWords = words(name);
    const aliasWords = skill.aliases.map((a) => a.split('-'));
    const wordPrefix = (ws: string[]) =>
      qWords.every((qw) => ws.some((w) => w.startsWith(qw)));
    if (wordPrefix(nameWords) || aliasWords.some(wordPrefix)) return MatchTier.WordPrefix;
  }
  // One-letter substrings match nearly everything, so they don't count.
  if (q.length >= 2) {
    if (name.includes(q)) return MatchTier.Substring;
    if (qs.length >= 2 && (skill.slug.includes(qs) || skill.aliases.some((a) => a.includes(qs)))) {
      return MatchTier.Substring;
    }
  }
  return null;
}

/**
 * Ranks skills for a query: exact slug/alias, then prefix on name or alias,
 * then word-prefix, then substring. Ties go to popular, then shorter, names.
 */
export function searchSkills(catalog: readonly SkillEntry[], query: string, limit = 8): SkillMatch[] {
  const matches: SkillMatch[] = [];
  for (const skill of catalog) {
    const tier = matchTier(skill, query);
    if (tier !== null) matches.push({ skill, tier });
  }
  matches.sort(
    (a, b) =>
      a.tier - b.tier ||
      popularityRank(a.skill) - popularityRank(b.skill) ||
      a.skill.name.length - b.skill.name.length ||
      a.skill.name.localeCompare(b.skill.name),
  );
  return matches.slice(0, Math.max(0, limit));
}

/**
 * Optimal string alignment distance (Levenshtein plus adjacent swaps, so
 * "pyhton" is 1 edit from "python"). Returns max + 1 early once it is
 * clear the distance exceeds `max`.
 */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur[j] = d;
      rowMin = Math.min(rowMin, d);
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/**
 * Suggests the closest skill for a likely typo ("Pyhton" -> Python,
 * "javscript" -> JavaScript). Only for queries of 4+ characters, at most
 * 2 edits away, and never when the query already matches a skill exactly.
 */
export function didYouMean(query: string, catalog: readonly SkillEntry[]): SkillEntry | null {
  const q = normalizeQuery(query);
  const qs = skillSlug(q);
  if (qs.length < 4) return null;
  const maxEdits = 2;
  let best: SkillEntry | null = null;
  let bestDist = maxEdits + 1;
  let bestRank = Number.MAX_SAFE_INTEGER;
  for (const skill of catalog) {
    if (skill.slug === qs || skill.aliases.includes(qs)) return null;
    for (const candidate of [skill.slug, ...skill.aliases]) {
      // Short candidates make 2 edits too permissive ("java" vs "jira").
      const limit = Math.min(maxEdits, candidate.length <= 4 ? 1 : maxEdits);
      const d = editDistance(qs, candidate, limit);
      if (d > limit) continue;
      const rank = popularityRank(skill);
      if (d < bestDist || (d === bestDist && rank < bestRank)) {
        best = skill;
        bestDist = d;
        bestRank = rank;
      }
    }
  }
  return best;
}

/** Maps a role family (e.g. 'data') to words found in matching skill categories. */
const FAMILY_CATEGORY_HINTS: Record<string, string[]> = {
  software: ['software', 'programming', 'web', 'mobile', 'development', 'devops', 'cloud', 'database', 'tools'],
  data: ['data', 'analytics', 'statistics', 'database', 'bi'],
  ai: ['ai', 'machine-learning', 'ml', 'data', 'programming'],
  design: ['design', 'creative', 'ui', 'ux', 'video', 'media'],
  business: ['business', 'management', 'finance', 'accounting', 'sales', 'marketing', 'office'],
  marketing: ['marketing', 'content', 'social', 'communication', 'creative'],
  finance: ['finance', 'accounting', 'office', 'business'],
  people: ['hr', 'operations', 'communication'],
  operations: ['operations', 'office', 'business'],
  engineering: ['engineering', 'office'],
  healthcare: ['healthcare', 'communication'],
  education: ['education', 'communication', 'office'],
  legal: ['legal', 'finance', 'communication'],
};

function categoryKey(category: string | null): string {
  return skillSlug(category ?? 'other') || 'other';
}

export function categoryMatchesFamily(category: string | null, family: string): boolean {
  const cat = categoryKey(category);
  const fam = skillSlug(family);
  if (!fam) return false;
  const hints = FAMILY_CATEGORY_HINTS[fam] ?? [fam];
  const parts = cat.split('-');
  return hints.some((h) => cat === h || cat.includes(h) || parts.includes(h));
}

/**
 * Skills to show before the user types: popular skills in the family's
 * categories first (when given), then a mix that round-robins across
 * categories so one area doesn't crowd out the rest.
 */
export function suggestSkills(
  catalog: readonly SkillEntry[],
  opts: { family?: string; exclude?: ReadonlySet<string>; limit?: number } = {},
): SkillEntry[] {
  const { family, exclude = new Set<string>(), limit = 12 } = opts;
  const byPopularity = [...catalog]
    .filter((s) => !exclude.has(s.slug))
    .sort((a, b) => popularityRank(a) - popularityRank(b) || a.name.localeCompare(b.name));

  const out: SkillEntry[] = [];
  const taken = new Set<string>();
  const take = (s: SkillEntry) => {
    if (out.length < limit && !taken.has(s.slug)) {
      taken.add(s.slug);
      out.push(s);
    }
  };

  if (family) {
    for (const s of byPopularity) if (categoryMatchesFamily(s.category, family)) take(s);
  }

  // Round-robin across categories, each queue already in popularity order.
  // Categories holding the most popular skills go first.
  const queues = new Map<string, SkillEntry[]>();
  for (const s of byPopularity) {
    if (taken.has(s.slug)) continue;
    const key = categoryKey(s.category);
    const q = queues.get(key);
    if (q) q.push(s);
    else queues.set(key, [s]);
  }
  const lists = [...queues.values()];
  for (let round = 0; out.length < limit && lists.some((l) => l.length > round); round++) {
    const picks = lists.flatMap((l) => (l[round] ? [l[round]] : []));
    picks.sort((a, b) => popularityRank(a) - popularityRank(b));
    picks.forEach(take);
  }
  return out;
}
