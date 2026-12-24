// Skill and keyword matching shared by Job Fit (job-fit.ts) and the ATS engine
// (src/features/resume/ats). Pure and deterministic; no imports beyond the
// alias data, so it runs in Deno and in the app.
//
// Two strings name the same skill when their *canonical key* is equal:
//   1. normalize: lowercase, strip accents, "&" → "and", ".net" → "dotnet",
//      dots inside words removed ("node.js" → "nodejs", "B.Tech" → "btech"),
//      every other character except + and # becomes a space;
//   2. stem each word by removing a simple plural ("dashboards" → "dashboard",
//      "technologies" → "technology");
//   3. join the words without spaces ("power bi" and "powerbi" both → "powerbi");
//   4. look the result up in the alias table (skill-aliases.ts), so "JS",
//      "ECMAScript" and "JavaScript" share one key;
//   5. if it is not a known skill, drop filler words ("knowledge of", "strong",
//      "skills", "programming"…) and look up again: "Proficiency in MS Excel" →
//      "ms excel" → Microsoft Excel.
// A job skill also counts as present when it (or one of its aliases) appears as a
// whole phrase in the résumé text, except for terms that are everyday words. A known
// name typed as separate words counts too ("Java Script"), except where ordinary
// wording only joins up into it by accident ("I am" is not IAM), and a one-word name
// doesn't count where it is used as an ordinary word ("tally the cash" is not Tally).
import {
  CATALOG_ROWS,
  EVERYDAY_PHRASES,
  EVERYDAY_USES,
  EXTRA_ALIASES,
  EXTRA_ROWS,
  IMPLIED_SKILLS,
  SHORT_TEXT_SAFE_TERMS,
  TEXT_UNSAFE_TERMS,
  type SkillAliasRow,
  type SkillKind,
} from './skill-aliases.ts';

/** Words that say how well you know a skill rather than which skill it is (already stemmed). */
const FILLER_WORDS = new Set([
  'knowledge', 'of', 'in', 'with', 'on', 'proficiency', 'proficient', 'experience', 'experienced',
  'hand', 'handson', 'strong', 'good', 'excellent', 'basic', 'working', 'familiarity', 'familiar',
  'understanding', 'skill', 'programming', 'language', 'fundamental', 'concept', 'expertise',
  'expert', 'solid', 'sound', 'advanced', 'tool', 'framework', 'the', 'a', 'an',
]);

/** Simple, deterministic plural stripping. Applied identically to both sides. */
export function stemWord(w: string): string {
  if (w.length <= 3 || !/^[a-z]+$/.test(w) || w.endsWith('js') || w === 'canvas') return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ss') || w.endsWith('us') || w.endsWith('is')) return w;
  if (w.endsWith('s')) return w.slice(0, -1);
  return w;
}

/** Normalized, stemmed words of any text. */
export function normalizeWords(input: string): string[] {
  const s = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(^|[^a-z0-9])\.net\b/g, '$1dotnet')
    .replace(/&/g, ' and ')
    .replace(/([a-z0-9])\.(?=[a-z0-9])/g, '$1')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();
  if (!s) return [];
  return s.split(' ').map(stemWord);
}

/** Space-free key of a term, before alias lookup. */
export function compactKey(term: string): string {
  return normalizeWords(term).join('');
}

type CatalogEntry = { name: string; kind: SkillKind; forms: string[] };

const ENTRIES: CatalogEntry[] = [];
/** compact key → entry index */
const KEY_TO_ENTRY = new Map<string, number>();
/** spaced normalized phrase (text-safe forms only) → entry index */
const PHRASE_TO_ENTRY = new Map<string, number>();
const UNSAFE = new Set(TEXT_UNSAFE_TERMS);
const SHORT_SAFE = new Set(SHORT_TEXT_SAFE_TERMS);
const wording = (phrases: readonly string[]) => ({ phrases: new Set(phrases), longest: Math.max(...phrases.map((p) => p.split(' ').length)) });
/** Everyday wording that joins up into a name, and everyday uses of a name of one word. */
const JOINED_UP = wording(EVERYDAY_PHRASES);
const ONE_WORD = wording(EVERYDAY_USES);
const EVERYDAY_WORDS = new Set([...EVERYDAY_PHRASES, ...EVERYDAY_USES].flatMap((p) => p.split(' ')));
let longestPhrase = 1;

/** Whether a normalized phrase can be trusted when found in free text. */
function textSafe(words: string[]): boolean {
  const spaced = words.join(' ');
  if (!spaced || UNSAFE.has(spaced)) return false;
  if (words.join('').length <= 2 && !SHORT_SAFE.has(spaced)) return false;
  return true;
}

function addEntry(row: SkillAliasRow) {
  const [kind, name, ...aliases] = row;
  const idx = ENTRIES.length;
  const forms = [name, ...aliases, ...(EXTRA_ALIASES[name] ?? [])];
  ENTRIES.push({ name, kind, forms });
  for (const f of forms) {
    const words = normalizeWords(f);
    const key = words.join('');
    if (!key) continue;
    if (!KEY_TO_ENTRY.has(key)) KEY_TO_ENTRY.set(key, idx);
    if (textSafe(words)) {
      const spaced = words.join(' ');
      if (!PHRASE_TO_ENTRY.has(spaced)) PHRASE_TO_ENTRY.set(spaced, idx);
      // "Power BI" also matches the one-word spelling "PowerBI" in text.
      if (words.length > 1 && !PHRASE_TO_ENTRY.has(key)) PHRASE_TO_ENTRY.set(key, idx);
      longestPhrase = Math.max(longestPhrase, words.length);
    }
  }
}
for (const row of CATALOG_ROWS) addEntry(row);
for (const row of EXTRA_ROWS) addEntry(row);

const IMPLIED = new Map<number, number[]>();
for (const [from, tos] of Object.entries(IMPLIED_SKILLS)) {
  const a = KEY_TO_ENTRY.get(compactKey(from));
  if (a === undefined) continue;
  IMPLIED.set(
    a,
    tos.map((t) => KEY_TO_ENTRY.get(compactKey(t))).filter((x): x is number => x !== undefined),
  );
}

function entryIndex(term: string): number | undefined {
  const words = normalizeWords(term);
  const hit = KEY_TO_ENTRY.get(words.join(''));
  if (hit !== undefined) return hit;
  const stripped = words.filter((w) => !FILLER_WORDS.has(w));
  return stripped.length ? KEY_TO_ENTRY.get(stripped.join('')) : undefined;
}

/**
 * Canonical key for a skill. Two names are the same skill when their keys are
 * equal. Known skills map to "#<catalog index>", anything else to its compact form
 * with filler words removed.
 */
export function canonicalSkillKey(term: string): string {
  const idx = entryIndex(term);
  if (idx !== undefined) return `#${idx}`;
  const words = normalizeWords(term);
  const stripped = words.filter((w) => !FILLER_WORDS.has(w)).join('');
  return stripped || words.join('');
}

/** Whether a term is a known tool or domain skill ('T'), a known soft skill or language ('S'), or unknown (null). */
export function skillKind(term: string): SkillKind | null {
  const idx = entryIndex(term);
  if (idx !== undefined) return ENTRIES[idx].kind;
  const kinds = skillAlternatives(term).map((t) => entryIndex(t)).filter((i) => i !== undefined).map((i) => ENTRIES[i].kind);
  return kinds.includes('T') ? 'T' : (kinds[0] ?? null);
}

/** The catalog display name for a term ("js" → "JavaScript"), or null if unknown. */
export function catalogSkillName(term: string): string | null {
  const idx = entryIndex(term);
  return idx === undefined ? null : ENTRIES[idx].name;
}

/** Any number reads as "#" and any "5th" as "#th", so one everyday use covers them all. */
const numberless = (word: string) => word.replace(/^\d+(st|nd|rd|th)$/, '#th').replace(/^\d+$/, '#');

/** Whether the `n` words at `i` are part of everyday wording. One word has its own list: "a ML" isn't AML, but its "ML" stays a skill. */
function isEveryday(words: readonly string[], i: number, n: number): boolean {
  const { phrases, longest } = n === 1 ? ONE_WORD : JOINED_UP;
  for (let m = n; m <= longest; m++)
    for (let start = Math.max(0, i + n - m); start <= i && start + m <= words.length; start++)
      if (phrases.has(words.slice(start, start + m).map(numberless).join(' '))) return true;
  return false;
}

/** The known name in the `n` words at `i`, also when it is one word typed as several ("java script" → JavaScript). */
function entryAt(words: readonly string[], i: number, n: number): number | undefined {
  const slice = words.slice(i, i + n);
  const idx = PHRASE_TO_ENTRY.get(slice.join(' ')) ?? (n > 1 ? PHRASE_TO_ENTRY.get(slice.join('')) : undefined);
  return idx !== undefined && !isEveryday(words, i, n) ? idx : undefined;
}

/** Normalized text with fast whole-phrase lookup. */
export type TextIndex = { words: string[]; spaced: string; tokens: Set<string>; joined?: Set<string> };

export function indexText(text: string): TextIndex {
  const words = normalizeWords(text);
  return { words, spaced: ` ${words.join(' ')} `, tokens: new Set(words) };
}

/** Names the text writes with an extra space ("Java Script", "Adobe In Design"), without it. Worked out once, when first needed. */
function joinedNames(index: TextIndex): Set<string> {
  const { words } = index;
  const splitAt = (i: number) => [2, 3].filter((n) => i + n <= words.length && entryAt(words, i, n) !== undefined);
  index.joined ??= new Set(words.flatMap((_, i) => splitAt(i).map((n) => words.slice(i, i + n).join(''))));
  return index.joined;
}

/** Whether `term` appears as a whole phrase in the indexed text (never for everyday-word terms). */
export function textHasTerm(index: TextIndex, term: string): boolean {
  const words = normalizeWords(term);
  if (!textSafe(words)) return false;
  if (index.spaced.includes(` ${words.join(' ')} `)) {
    if (!words.some((w) => EVERYDAY_WORDS.has(w))) return true;
    // At least one place where it is the skill and not everyday wording.
    if (index.words.some((_, i) => words.every((w, k) => index.words[i + k] === w) && !isEveryday(index.words, i, words.length))) return true;
  }
  const joined = words.join('');
  return (words.length > 1 && index.tokens.has(joined)) || joinedNames(index).has(joined);
}

/** Every surface form worth looking for in text: the term itself plus its catalog name and aliases. */
function surfaceForms(term: string): string[] {
  const idx = entryIndex(term);
  return idx === undefined ? [term] : [term, ...ENTRIES[idx].forms];
}

/**
 * The alternatives in a job skill written as a choice: "Power BI or Tableau",
 * "VLOOKUP/XLOOKUP". A slash splits only when every side has 3+ characters, so
 * "A/B Testing", "CI/CD" and "UI/UX" stay whole. A choice in brackets after a general
 * skill counts the skill too: "CRM (Zoho or Salesforce)" → CRM, Zoho, Salesforce.
 * Returns [] when it is not a choice.
 */
export function skillAlternatives(term: string): string[] {
  const bracket = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(term.trim());
  if (bracket) {
    const inner = skillAlternatives(bracket[2]);
    if (inner.length) return [bracket[1].trim(), ...inner];
  }
  const byOr = term.split(/\s+or\s+/i).map((t) => t.trim()).filter(Boolean);
  if (byOr.length > 1) return byOr;
  const bySlash = term.split(/\s*\/\s*/).map((t) => t.trim());
  if (bySlash.length > 1 && bySlash.every((t) => t.length >= 3)) return bySlash;
  return [];
}

export type SkillMatcher = {
  /** True when the candidate has this skill (listed, implied, or named in the text). */
  has: (term: string) => boolean;
};

/**
 * Builds a matcher over a candidate's listed skills and résumé text. Adding a
 * skill or text can only turn more terms into matches, never fewer.
 */
export function createSkillMatcher(skills: readonly string[], text: string): SkillMatcher {
  const keys = new Set<string>();
  // "MS Excel (Pivot Tables, VLOOKUP)" lists three skills: the whole entry and each part.
  const parts = skills.flatMap((s) => {
    const split = s.split(/[(),;]/).map((p) => p.trim()).filter(Boolean);
    return split.length > 1 ? [s, ...split] : [s];
  });
  for (const s of parts) {
    if (!s.trim()) continue;
    keys.add(canonicalSkillKey(s));
    const idx = entryIndex(s);
    if (idx !== undefined) for (const imp of IMPLIED.get(idx) ?? []) keys.add(`#${imp}`);
  }
  const index = indexText(text);
  const hasOne = (term: string) => {
    if (!term.trim()) return false;
    if (keys.has(canonicalSkillKey(term))) return true;
    return surfaceForms(term).some((f) => textHasTerm(index, f));
  };
  // A choice ("Power BI or Tableau") is met by any one of its alternatives.
  return { has: (term) => hasOne(term) || skillAlternatives(term).some(hasOne) };
}

export type CatalogHit = { name: string; kind: SkillKind; count: number; first: number };

/**
 * Finds catalog skills in a list of normalized words, longest phrase first, each
 * word used at most once. Returns one hit per skill (with its count and first word
 * position) and a mask of the words that belong to a hit.
 */
export function scanCatalog(words: readonly string[]): { hits: CatalogHit[]; used: boolean[] } {
  const used = new Array<boolean>(words.length).fill(false);
  const hits = new Map<number, CatalogHit>();
  for (let n = longestPhrase; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      let free = true;
      for (let k = i; k < i + n; k++) if (used[k]) free = false;
      if (!free) continue;
      const idx = entryAt(words, i, n);
      if (idx === undefined) continue;
      for (let k = i; k < i + n; k++) used[k] = true;
      const prev = hits.get(idx);
      if (prev) {
        prev.count += 1;
        prev.first = Math.min(prev.first, i);
      } else {
        hits.set(idx, { name: ENTRIES[idx].name, kind: ENTRIES[idx].kind, count: 1, first: i });
      }
    }
  }
  return { hits: [...hits.values()].sort((a, b) => a.first - b.first), used };
}

/** Catalog skills named anywhere in free text, in order of first mention. */
export function findCatalogSkills(text: string): CatalogHit[] {
  return scanCatalog(normalizeWords(text)).hits;
}

/** De-duplicates terms by canonical key, keeping the first spelling. */
export function uniqueSkills(terms: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of terms) {
    const t = raw.trim().replace(/\s+/g, ' ');
    if (!t) continue;
    const k = canonicalSkillKey(t);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/** Internal, for tests: compact keys that two different skills both claim. */
export function aliasCollisions(): string[] {
  const owner = new Map<string, number>();
  const out: string[] = [];
  ENTRIES.forEach((e, idx) => {
    for (const f of e.forms) {
      const k = compactKey(f);
      const o = owner.get(k);
      if (o !== undefined && o !== idx) out.push(`${k}: ${ENTRIES[o].name} / ${e.name}`);
      else owner.set(k, idx);
    }
  });
  return out;
}
