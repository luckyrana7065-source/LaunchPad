// Word lists and text tests used by the ATS checks. Pure, no React.

/**
 * Strong action verbs, base form. A bullet passes when its first word is one of
 * these, or its past tense / third person ("Built", "Leads"). Drawn from the
 * verb lists recruiters and university career centres publish (Harvard FAS
 * Mignone Center, Indeed, The Muse), trimmed to verbs that describe a result.
 */
const BASE_VERBS = `
accelerate achieve acquire adapt address administer advise advocate align allocate analyze anchor apply appraise
architect arrange assemble assess audit author automate balance benchmark boost brief budget build calculate campaign
capture catalogue categorize champion chart clarify clean close cluster coach code collaborate collect command compile complete compose
compute conceive conceptualize conduct configure consolidate construct consult contribute control convert coordinate
craft create curate customize cut debug decrease define delegate deliver deploy design detect determine develop devise
diagnose digitize direct discover dispatch document double draft drive earn edit educate eliminate enable encourage
engineer enhance enrich establish estimate evaluate examine exceed execute expand expedite experiment explore extract
facilitate finalize fix forecast forge formulate found generate grow guide halve handle head hire host identify
illustrate implement improve increase influence initiate innovate inspect install institute instruct integrate interpret
interview introduce invent investigate launch lead leverage lift lower maintain manage map market master maximize measure
mentor merge migrate minimize mobilize model modernize monitor motivate navigate negotiate onboard operate optimize
orchestrate organize originate outperform overhaul oversee own partner perform pilot pioneer plan predict prepare present
prioritize process produce program promote propose prototype provide publish quantify raise rank rebuild recommend
reconcile recruit redesign reduce refactor refine regulate rehabilitate reorganize repair report represent research
resolve restructure revamp review revitalize revise save scale schedule score screen secure segment select sell
serve ship simplify solve source spearhead specify standardize steer streamline strengthen structure supervise survey
synthesize systematize target teach test track train transform translate triage troubleshoot tutor uncover unify upgrade
validate verify visualize volunteer win write
`
  .trim()
  .split(/\s+/);

/** Irregular past tenses that the suffix rules below would miss. */
const IRREGULAR = `built led ran drove won wrote grew cut taught sold set brought began chose found held kept spoke oversaw
undertook rebuilt made shipped forged sped rewrote overtook outgrew withdrew bought`
  .trim()
  .split(/\s+/);

const VERBS = new Set([...BASE_VERBS, ...IRREGULAR]);

/** True when the word is an action verb in base, past (-ed/-d/-ied) or 3rd-person (-s/-es) form. */
export function isActionVerb(word: string): boolean {
  // British spellings (common in India): "analysed", "optimise" → "-yze/-ize" forms.
  const w = word
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/ys(e|ed|es)$/, 'yz$1')
    .replace(/is(e|ed|es)$/, 'iz$1');
  if (!w) return false;
  if (VERBS.has(w)) return true;
  const candidates = [
    w.endsWith('ied') ? `${w.slice(0, -3)}y` : null,
    w.endsWith('ed') ? w.slice(0, -2) : null,
    w.endsWith('d') ? w.slice(0, -1) : null,
    w.endsWith('ed') && w.length > 4 && w[w.length - 3] === w[w.length - 4] ? w.slice(0, -3) : null, // planned → plan
    w.endsWith('ies') ? `${w.slice(0, -3)}y` : null,
    w.endsWith('es') ? w.slice(0, -2) : null,
    w.endsWith('s') ? w.slice(0, -1) : null,
  ];
  return candidates.some((c) => c !== null && VERBS.has(c));
}

/** First word of a bullet, ignoring leading bullet glyphs, dashes and numbering. */
export function firstWord(text: string): string {
  const m = text.replace(/^[\s\-–—*•·>\d.)]+/, '').match(/[A-Za-z][A-Za-z'-]*/);
  return m ? m[0] : '';
}

/**
 * Phrases that describe duties instead of results. Recruiter guides (Indeed,
 * TopResume, Harvard) single these out: they hide what you actually achieved.
 */
export const WEAK_PHRASES = [
  'responsible for',
  'worked on',
  'worked as',
  'helped with',
  'helped in',
  'helped to',
  'assisted with',
  'assisted in',
  'involved in',
  'participated in',
  'duties included',
  'tasked with',
  'in charge of',
  'was part of',
  'part of a team',
  'various tasks',
  'etc',
];

/**
 * Buzzwords that recruiters skip because anyone can claim them (LinkedIn's
 * yearly "most overused words" lists, Harvard and Indeed résumé guides). They
 * are fine when the same sentence proves them with a number.
 */
export const CLICHES = [
  'hardworking',
  'hard working',
  'hard-working',
  'team player',
  'go-getter',
  'go getter',
  'detail-oriented',
  'detail oriented',
  'results-driven',
  'results driven',
  'result oriented',
  'result-oriented',
  'self-motivated',
  'self motivated',
  'highly motivated',
  'think outside the box',
  'out of the box thinker',
  'dynamic individual',
  'quick learner',
  'fast learner',
  'synergy',
  'go-to person',
  'perfectionist',
  'best of breed',
];

/** Contains a number, %, ₹/Rs/$ amount, or a number word: the result is measurable. */
const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|hundreds|thousand|thousands|lakh|lakhs|crore|crores|million|billion|dozen|dozens|half|double|doubled|tripled|twice|thrice)\b/i;
// An AI placeholder like "[X]%" or "₹[amount]" is a gap to fill, not a result: ignore it.
const PLACEHOLDER = /\[[^\][\n]{1,40}\][%₹$€£]?|[₹$€£]\[[^\][\n]{1,40}\]/g;
export function isQuantified(raw: string): boolean {
  const text = raw.replace(PLACEHOLDER, ' ');
  return /\d/.test(text) || /[%₹$€£]/.test(text) || /\bRs\.?\b|\bINR\b/i.test(text) || NUMBER_WORDS.test(text);
}

const PRONOUN = /(^|[^\w/])(i|me|my|mine|myself)(?![\w/'’])/i;
export function hasFirstPerson(text: string): boolean {
  // "I/O" and "I'm"-style contractions are handled: I/O is excluded, I'm counts.
  return PRONOUN.test(text) || /(^|\s)i['’](m|ve|d|ll)\b/i.test(text);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WEAK_RE = new RegExp(`(^|[^a-z])(${WEAK_PHRASES.map(escape).join('|')})(?![a-z])`, 'i');
const CLICHE_RE = new RegExp(`(^|[^a-z])(${CLICHES.map(escape).join('|')})(?![a-z])`, 'gi');

export function weakPhrase(text: string): string | null {
  const m = text.match(WEAK_RE);
  return m ? m[2].toLowerCase() : null;
}

/** Clichés in a text that are not backed by a number in the same sentence. */
export function unprovenCliches(text: string): string[] {
  const out: string[] = [];
  for (const sentence of text.split(/[.!?;]+\s+|\n+/)) {
    if (isQuantified(sentence)) continue;
    for (const m of sentence.matchAll(CLICHE_RE)) out.push(m[2].toLowerCase());
  }
  return out;
}

/** The text with every cliché phrase blanked out (so "team player" is not read as the skill Teamwork). */
export function stripCliches(text: string): string {
  return text.replace(CLICHE_RE, '$1 ');
}

export function wordCount(text: string): number {
  const m = text.trim().match(/[^\s]+/g);
  return m ? m.length : 0;
}

/** Sentences in a paragraph (ends with . ! ? or the end of the text). */
export function sentenceCount(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/[.!?]+(?:\s+(?=[A-Z0-9₹"“(])|\s*$)/).filter((s) => wordCount(s) > 0).length;
}

/**
 * Characters that some parsers mangle or drop: emoji and pictographs, arrows,
 * stars, check marks, dingbats, box drawing and icon-font glyphs (private use
 * area). Written as explicit ranges so it works without Unicode property escapes.
 * ₹, ©, ™, en/em dashes and ordinary bullets are fine.
 */
const UNSAFE_CHARS = /[\u2190-\u21FF\u2300-\u23FF\u2500-\u27BF\u2B00-\u2BFF\uE000-\uF8FF\uFE0F]|[\uD83C-\uD83E][\uDC00-\uDFFF]/;
export function hasUnsafeChars(text: string): boolean {
  return UNSAFE_CHARS.test(text);
}

/** A paragraph of 4+ words written mostly in capitals. */
export function isShouting(text: string): boolean {
  if (wordCount(text) < 4) return false;
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length < 12) return false;
  const upper = letters.replace(/[^A-Z]/g, '').length;
  return upper / letters.length >= 0.7;
}

export const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/** 10-digit Indian mobile (optionally +91 / 0 prefixed) or any 10–13 digit international number. */
export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  if (!/^[+\d\s().-]+$/.test(phone.trim())) return false;
  return digits.length >= 10 && digits.length <= 13;
}
