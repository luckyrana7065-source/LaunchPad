// Checks what the model read against the posting's own text, with plain rules. The model reads
// the same posting a little differently each time (a must-have left out, the years for one skill
// taken for the whole job), and Job Fit moves a lot on those. Rules give the same answer every time.
import { aboutTheJob, type PostLine, postLines } from '../_shared/contracts/job-text.ts';
import { canonicalSkillKey, type CatalogHit, findCatalogSkills, normalizeWords, skillAlternatives, skillKind } from '../_shared/contracts/skill-match.ts';
import { JOB_LIMITS, type NormalizedJob } from './normalize.ts';

export type Years = { min: number; max: number | null };

const NUM = String.raw`(\d{1,2}(?:\.\d)?)`;
const UNIT = String.raw`\)?\s*(?:years?|yrs?|yoe)\b`;
const RANGE = new RegExp(`${NUM}\\s*(?:years?|yrs?)?\\s*(?:-|–|—|to)\\s*${NUM}\\s*\\+?\\s*${UNIT}`, 'gi');
const SINGLE = new RegExp(`${NUM}\\s*(\\+|plus\\b|or more\\b)?\\s*${UNIT}`, 'gi');
/** "Up to 5 years", "maximum 5 yrs": a ceiling, not what someone needs at least. */
const CEILING = new RegExp(`\\b(?:max(?:imum)?|up\\s*to|less than|under|below|not more than)\\s*(?:of\\s*)?:?\\s*${NUM}\\s*${UNIT}`, 'gi');
/** Words that make a number of years about the candidate's experience. */
const EXPERIENCE_CUE = /\b(experience|exp|yoe|minimum|min|at least|hands[ -]on|background|worked|working)\b/i;
/** "We have 20 years of experience", a bond, an age, years of schooling: not what the job asks for. */
const NOT_ASKED =
  /\b(we have|we've|we bring|our \d+|(company|firm|team|leader) (with|has|have)|founded|established|legacy|bond|agreement|tenure|warranty|aged?|old|education|schooling|pass(ed)?[ -]?outs?|gap|last|past)\b/i;
const PREFERRED = /\b(prefer\w*|good to have|nice to have|a plus|added advantage|advantage|desirable|bonus|optional)\b/i;
/** "Experience: 2-4 years", "Work experience required - 5+ yrs": the posting's own headline figure. */
const LABELLED = /^\W*((total|work|relevant|required|overall|minimum|min)\s+)*(experience|exp)\b(\s+(required|needed|level|range))?\s*[:\-–(]/i;
const MAX_PLAUSIBLE_YEARS = 30;

function yearsIn(sentence: string): Years[] {
  const out: Years[] = [];
  const rest = sentence.replace(RANGE, (_m, a: string, b: string) => {
    const [min, max] = [Number(a), Number(b)];
    if (min <= max && max <= MAX_PLAUSIBLE_YEARS) out.push({ min, max });
    return ' ';
  });
  let ceiling: number | null = null;
  const minimums = rest.replace(CEILING, (_m, n: string) => {
    ceiling = Number(n);
    return ' ';
  });
  for (const m of minimums.matchAll(SINGLE)) {
    const min = Number(m[1]);
    if (min <= MAX_PLAUSIBLE_YEARS) out.push({ min, max: ceiling !== null && ceiling >= min ? ceiling : null });
  }
  return out;
}

/**
 * The years of experience a posting's text asks for: its labelled figure ("Experience: 2-4 years"),
 * else the highest one asked for ("6+ years in analytics, 3+ leading a team" → 6). `all` is every
 * figure found. null when the text states none.
 */
export function statedExperience(text: string | null | undefined): { years: Years; all: Years[] } | null {
  const all: Years[] = [];
  let labelled: Years | null = null;
  for (const { section, text: line, head } of postLines(text)) {
    if (section === 'company') continue;
    const sentence = head ? `${head}: ${line}` : line;
    // "Experience: 2-4 years", or the line under an "Experience" heading.
    const isLabelled = section === 'experience' || LABELLED.test(sentence);
    if (!isLabelled && (!EXPERIENCE_CUE.test(sentence) || NOT_ASKED.test(sentence))) continue;
    if (PREFERRED.test(sentence)) continue;
    const found = yearsIn(sentence);
    if (isLabelled) labelled ??= found[0] ?? null;
    all.push(...found);
  }
  if (all.length === 0) return null;
  return { years: labelled ?? all.reduce((a, b) => (b.min > a.min ? b : a)), all };
}

function groundExperience(job: NormalizedJob): Pick<NormalizedJob, 'experience_min' | 'experience_max'> {
  const read = { experience_min: job.experience_min, experience_max: job.experience_max };
  const stated = statedExperience(job.description_text);
  if (!stated) return read;
  const { years, all } = stated;
  const asked = { experience_min: years.min, experience_max: years.max };
  if (read.experience_min == null && read.experience_max == null) return asked;
  if (read.experience_min === years.min) return { experience_min: years.min, experience_max: read.experience_max ?? years.max };
  // One of the text's other figures, such as the years for a single skill. A figure the text doesn't
  // have was read somewhere else on the screen (a "0-1 years" label), and stands.
  return all.some((y) => y.min === read.experience_min) ? asked : read;
}

const SKILL_CUE = /\b(knowledge of|proficien\w+|experience (in|with|using)|expertise|familiar\w*|hands[ -]on|must (have|know)|skilled in|command of)\b/i;
/** Words that describe work in general. Alone, or around a skill's name, they don't name another skill. */
const GENERIC = new Set(
  `ai driven centric powered based tool framework technique solution project execution executing deliver delivery delivering consulting strategy
strategic architecture technical technology design designing scalable innovative innovation end to implementation implementing application applying
business system platform approach method methodology concept complex challenge process best practice knowledge of in with on and the a an for proficiency
proficient experience experienced hand strong good excellent basic working familiarity understanding skill expertise expert advanced management managing
enterprise cross functional team client requirement impact measurement development developing building using use modern`.split(/\s+/),
);
/** Below this many skills in its lists, what a post's duties name counts as required too. */
const FEW_SKILLS = 3;
const FROM_DUTIES_MAX = 10;
/** Business functions a post mentions in passing ("weekly sales reports"): not a skill to have unless it asks for it. */
const IN_PASSING = new Set(['Sales', 'Inside Sales', 'Marketing', 'Accounting', 'Finance', 'Recruitment', 'Customer Service', 'Agile'].map((s) => canonicalSkillKey(s)));
/** Words are compared by their start, so "monitoring patients" says "patient monitoring" and "monitors". */
const ROOT_CHARS = 5;

/** One thing a post asks for: a list entry, or part of a sentence. */
type Ask = {
  /** Known skills it names, by catalog name. Empty when the catalog knows none of them. */
  skills: string[];
  /** Any one of them is enough: "Power BI or Tableau". */
  choice: boolean;
  preferred: boolean;
  roots: Set<string>;
};

const rootsOf = (words: readonly string[]) => words.map((w) => w.slice(0, ROOT_CHARS));
const nameOf = (h: CatalogHit) => h.name;
const key = canonicalSkillKey;

/** "SAP ABAP" is more than SAP: a known skill followed by an acronym we don't know keeps both. */
const WITH_MODULE = /^\W*[A-Z]{2,}\s+[A-Z]{3,}\W*$/;

/** What each requirement of the post names, in order. */
function asksOf(lines: PostLine[]): Ask[] {
  const out: Ask[] = [];
  for (const l of lines) {
    const inList = l.section !== 'other';
    if (!inList && !SKILL_CUE.test(l.text)) continue;
    const preferred = l.section === 'preferred' || PREFERRED.test(l.text);
    // Soft skills count where the post lists its requirements, not in passing.
    const named = (text: string) => findCatalogSkills(text).filter((h) => h.kind === 'T' || inList).map(nameOf);
    // "MS Excel: pivot tables, VLOOKUP" asks for one thing; what follows only describes it.
    const oneThing = l.head !== null && named(l.head).length > 0;
    // Commas inside brackets don't start a new thing: "SQL (joins, window functions)".
    const parts = oneThing ? [`${l.head}: ${l.text}`] : l.text.split(/[,;|•](?![^(]*\))|\band\b(?![^(]*\))/i);
    for (const part of parts) {
      const plain = oneThing ? l.head! : part.replace(/\([^)]*\)/g, ' ');
      const either = /\bor\b|\//i.test(plain);
      // "… or Tableau for dashboards": what the tools are for isn't one of the choices.
      let skills = named(either ? plain.replace(/\s(for|to)\s.*$/i, '') : plain);
      if (skills.length === 1 && WITH_MODULE.test(plain)) skills = [plain.trim()];
      const roots = new Set(rootsOf(normalizeWords(part)));
      if (roots.size > 0) out.push({ skills, choice: either && skills.length > 1, preferred, roots });
    }
  }
  return out;
}

/** Same skills on both sides of "or", in any order and spelling. */
const sameChoice = (a: string, skills: string[]) => {
  const alternatives = new Set(skillAlternatives(a).map(key));
  return alternatives.size === skills.length && skills.every((s) => alternatives.has(key(s)));
};

/**
 * The skills a post asks for, settled from its own text so that every reading of it gives the same
 * list. The skills its requirements name are always there, in the model's wording when it is the
 * same skill. What the model adds counts only when a requirement says it and we know no skill for
 * that requirement ("Objection handling"); a detail of a skill already listed, a summary in the
 * model's own words ("AI-driven consulting") and anything the post doesn't say are left out.
 * A post that names no skill we know keeps the model's list.
 */
function groundSkills(job: NormalizedJob): Pick<NormalizedJob, 'required_skills' | 'preferred_skills'> {
  const read = { required_skills: job.required_skills, preferred_skills: job.preferred_skills };
  const model = [...job.required_skills, ...job.preferred_skills];
  const lines = postLines(job.description_text).filter(aboutTheJob);
  const asks = asksOf(lines);
  // No list anywhere: Job Fit reads the text itself, and tells the person so.
  if (model.length === 0 && asks.every((a) => a.skills.length === 0)) return read;

  const required: string[] = [];
  const preferred: string[] = [];
  const seen = new Set<string>();
  const add = (skill: string, keys: string[], list: string[]) => {
    if (keys.every((k) => seen.has(k)) || skill.length > JOB_LIMITS.skill || list.length >= JOB_LIMITS.skillsPerList) return;
    for (const k of keys) seen.add(k);
    list.push(skill);
  };
  const addAsk = (a: Ask) => {
    const list = a.preferred ? preferred : required;
    if (a.choice) add(model.find((m) => sameChoice(m, a.skills)) ?? a.skills.join(' or '), a.skills.map(key), list);
    // "SAP ABAP" covers a later, plain "SAP".
    else for (const s of a.skills) add(model.find((m) => key(m) === key(s)) ?? s, [key(s), ...findCatalogSkills(s).map((h) => key(h.name))], list);
  };
  // A skill that is both a must and a plus is a must.
  for (const a of asks) if (!a.preferred) addAsk(a);
  for (const a of asks) if (a.preferred) addAsk(a);

  const tools = new Set(asks.flatMap((a) => a.skills).filter((s) => skillKind(s) !== 'S').map(key));
  const duties = findCatalogSkills(lines.filter((l) => l.section === 'other').map((l) => l.text).join('\n')).filter((h) => h.kind === 'T');
  const few = tools.size < FEW_SKILLS;
  const inEntry = new Set([...required, ...preferred].flatMap((s) => findCatalogSkills(s).map((h) => key(h.name))));
  const extra = duties.map(nameOf).filter((s) => !seen.has(key(s)) && !inEntry.has(key(s)) && (tools.size === 0 || !IN_PASSING.has(key(s))));
  for (const s of extra.slice(0, FROM_DUTIES_MAX)) add(model.find((m) => key(m) === key(s)) ?? s, [key(s)], few ? required : preferred);
  if (required.length + preferred.length === 0) return read;

  for (const m of model) {
    const words = normalizeWords(m).filter((w) => !GENERIC.has(w));
    if (words.length === 0) continue;
    const at = asks.filter((a) => rootsOf(words).every((r) => a.roots.has(r)));
    if (at.length === 0 || at.some((a) => a.skills.length > 0)) continue;
    add(m, [key(m)], at.every((a) => a.preferred) ? preferred : required);
  }
  return { required_skills: required, preferred_skills: preferred };
}

/** The job with its years and skills checked against its own text. */
export function groundJob<T extends NormalizedJob>(job: T): T {
  return { ...job, ...groundExperience(job), ...groundSkills(job) };
}
