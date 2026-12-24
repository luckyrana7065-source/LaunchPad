// Checks what the model read against the posting's own text, with plain rules. The model reads
// the same posting a little differently each time (a must-have left out, the years for one skill
// taken for the whole job), and Job Fit moves a lot on those. Rules give the same answer every time.
import { canonicalSkillKey, createSkillMatcher, findCatalogSkills } from '../_shared/contracts/skill-match.ts';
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
  for (const line of (text ?? '').split('\n')) {
    const isLabelled = LABELLED.test(line);
    for (const sentence of line.split(/(?<=[a-z)])[.;!]\s/i)) {
      if (!isLabelled && (!EXPERIENCE_CUE.test(sentence) || NOT_ASKED.test(sentence))) continue;
      if (PREFERRED.test(sentence)) continue;
      const found = yearsIn(sentence);
      if (isLabelled) labelled ??= found[0] ?? null;
      all.push(...found);
    }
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

type Section = 'required' | 'preferred' | 'other';
const HEADINGS: [Section, RegExp][] = [
  ['preferred', /^(good|nice) to have|^preferred|^bonus|^desirable|^(it'?s )?a plus|^brownie/i],
  ['required', /^(key |core |technical |required |must[ -]have |mandatory |basic |minimum |you )*(requirements?|skills?|qualifications?|must[ -]haves?|competenc(y|ies)|tech(nology)? stack|tools)\b|^what (you|we).{0,12}(need|bring|looking for)|^who you are/i],
  ['other', /^(about|company|benefits?|perks|what we offer|why (join|work)|(key |your |role |job )?responsibilit(y|ies)|what you.{0,8}do|role|job description|how to apply|location|salary|education|compensation)\b/i],
];
const HEADING_MAX_WORDS = 7;
const SKILL_CUE = /\b(knowledge of|proficien\w+|experience (in|with|using)|expertise|familiar\w*|hands[ -]on|must (have|know)|skilled in|command of)\b/i;

/** A list entry or sentence of the posting that names skills, and whether they are a must. */
type Ask = { text: string; preferred: boolean };

/** The parts of a posting that ask for skills, one per thing asked. */
function asks(text: string, isSkill: (s: string) => boolean): Ask[] {
  const out: Ask[] = [];
  let section: Section = 'other';
  for (const raw of text.split('\n')) {
    let line = raw.replace(/^[\s•·▪●*\-–—✓➤>]+/, '').trim();
    if (!line) continue;
    const [, head = '', body = ''] = /^([^:]{2,60}):\s*(.*)$/.exec(line) ?? [];
    const title = head || line;
    const heading = title.split(/\s+/).length <= HEADING_MAX_WORDS ? HEADINGS.find(([, re]) => re.test(title))?.[0] : undefined;
    // "Skills: Python, SQL" is a heading and its content; "Skills" alone starts a section.
    if (heading && (head || !/[,.]/.test(line))) {
      section = heading;
      if (!body) continue;
      line = body;
    }
    if (section === 'other' && !SKILL_CUE.test(line)) continue;
    const preferred = section === 'preferred' || PREFERRED.test(line);
    // "MS Excel: pivot tables, VLOOKUP" asks for one thing; what follows only describes it.
    const oneThing = !heading && !!head && isSkill(head);
    const parts = oneThing ? [head] : line.replace(/\([^)]*\)/g, ' ').split(/[,;|•]|\.\s|\band\b(?!\/)/i);
    out.push(...parts.map((p) => ({ text: p.trim(), preferred })).filter((a) => a.text));
  }
  return out;
}

/** Adds the skills the posting asks for by name that the model left out. Never removes any. */
function groundSkills(job: NormalizedJob): Pick<NormalizedJob, 'required_skills' | 'preferred_skills'> {
  const required = [...job.required_skills];
  const preferred = [...job.preferred_skills];
  // Nothing read: Job Fit reads the text itself then, and tells the person so.
  if (required.length + preferred.length === 0 || !job.description_text) return { required_skills: required, preferred_skills: preferred };
  const named = (text: string) => findCatalogSkills(text).filter((h) => h.kind === 'T').map((h) => h.name);
  const listed = (skill: string, texts: string[]) =>
    texts.some((s) => canonicalSkillKey(s) === canonicalSkillKey(skill) || createSkillMatcher([skill], '').has(s) || createSkillMatcher([], s).has(skill));

  for (const ask of asks(job.description_text, (s) => named(s).length > 0)) {
    // "Power BI or Tableau" needs only one of them, so it stays one entry.
    const choice = /\bor\b|\//i.test(ask.text);
    // "… or Tableau for dashboards": what the tools are for isn't one of the choices.
    const skills = named(choice ? ask.text.replace(/\s(for|to)\s.*$/i, '') : ask.text);
    if (skills.length === 0 || skills.some((s) => listed(s, [...required, ...preferred]))) continue;
    const list = ask.preferred ? preferred : required;
    for (const s of choice && skills.length > 1 ? [skills.join(' or ')] : skills) {
      if (s.length <= JOB_LIMITS.skill && list.length < JOB_LIMITS.skillsPerList) list.push(s);
    }
  }
  return { required_skills: required, preferred_skills: preferred };
}

/** The job with its years and skills checked against its own text. */
export function groundJob<T extends NormalizedJob>(job: T): T {
  return { ...job, ...groundExperience(job), ...groundSkills(job) };
}
