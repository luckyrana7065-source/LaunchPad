// Did the answer stay with the person's facts? Plain rules, no AI: numbers and names in an answer must
// come from what the person gave, also when they wrote them in words, in Hinglish or in short form.
import type { ResumeContent } from '../contracts/resume.ts';
import { createSkillMatcher, findCatalogSkills, normalizeWords } from '../contracts/skill-match.ts';
import { stem, wordsOf } from '../done-to.ts';
import { shownByWork } from '../plain-work.ts';

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** Whole sentences. The dots in "B.E. in Commerce", "R. K. Mehta" and "St. Agnes" end none. */
export const sentencesIn = (s: string): string[] =>
  s.replace(/(?<![.\w])([A-Z]|Dr|Mr|Mrs|Ms|St|No|Pvt|vs)\.(?=\s)/g, '$1').split(/(?<=[.!?])\s+(?![a-z(])/).filter((x) => wordCount(x) > 2);
export const placeholders = (s: string) => s.match(/\[[^\]]{1,40}\]/g) ?? [];
export const hasFirstPerson = (s: string) => /\bI\b/.test(s) || /\b(me|my|mine|we|our)\b/i.test(s);

// ---- numbers ------------------------------------------------------------------

/** Values a scale uses ("8.4/10", "100%"): always fine. */
const ALWAYS_ALLOWED = [10, 100];

const SMALL: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const LOOSE: Record<string, number> = { one: 1, single: 1, once: 1, twice: 2, both: 2, pair: 2, half: 50, quarter: 25, double: 2, doubled: 2, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, dozen: 12, fortnight: 2 };
/** Hindi numbers, in Roman letters and in Devanagari. Those that are English words too are only read in Hindi or Hinglish. */
const HINDI: Record<string, number> = {
  ek: 1, do: 2, dono: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12,
  pandrah: 15, bees: 20, pachees: 25, pachis: 25, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, aadha: 50, dedh: 1.5, dhai: 2.5, pehla: 1, pehli: 1, doosra: 2, dusra: 2,
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, बारह: 12, पंद्रह: 15, बीस: 20, पच्चीस: 25, तीस: 30, चालीस: 40, पचास: 50, डेढ़: 1.5, ढाई: 2.5,
};
const ENGLISH_TOO = new Set(['do', 'teen', 'char', 'che', 'tees', 'bees', 'das', 'nau']);
const SCALE: Record<string, number> = {
  hundred: 100, sau: 100, सौ: 100, thousand: 1000, k: 1000, hazar: 1000, hazaar: 1000, हज़ार: 1000, हजार: 1000,
  lakh: 100_000, lakhs: 100_000, lac: 100_000, lacs: 100_000, लाख: 100_000, crore: 10_000_000, crores: 10_000_000, cr: 10_000_000, करोड़: 10_000_000, million: 1_000_000,
};

/** Devanagari digits to ordinary ones. */
const plainDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

/** A month as a résumé stores it: "2025-05". */
const YEAR_MONTH = /(?<![\d-])((?:19|20)\d\d)-(?:0[1-9]|1[0-2])(?![\d-])/g;

/**
 * Numbers written with digits, commas removed ("2,000+" → "2000"); bracketed placeholders ("[X]%")
 * ignored. A placeholder is short and holds no quotes or brackets, so a JSON array in the source is
 * never mistaken for one. "2025-05" gives its year only: a job that ended in November doesn't make 11
 * a number the person gave.
 */
export function numbersIn(text: string): string[] {
  return (plainDigits(text).replace(/\[[^\][{}"]{1,40}\]/g, '').replace(YEAR_MONTH, '$1').match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ''));
}

/** Every value a text gives, however it is written: "do lakh", "20k", "twenty-five", "2024-25", "2nd". */
export function knownNumbers(source: string): Set<number> {
  const known = new Set<number>(ALWAYS_ALLOWED);
  const text = plainDigits(source);
  const add = (n: number) => {
    if (!Number.isFinite(n)) return;
    known.add(n);
    // The same amount in another unit: 200000 ↔ 2 lakh, 15000 ↔ 15k.
    for (const by of [1000, 100_000, 10_000_000]) if (n >= by) known.add(n / by);
  };
  for (const n of numbersIn(text)) {
    add(Number(n));
    // "3.5.2" or "12.30.45": a version or a time, each part counts.
    if ((n.match(/\./g)?.length ?? 0) > 1) n.split('.').forEach((p) => add(Number(p)));
  }
  // "2024-25" means 2025.
  for (const m of text.matchAll(/\b(20)(\d\d)\s*[-–/]\s*(\d\d)\b/g)) add(Number(m[1] + m[3]));

  const hindi = isHindi(source);
  const words = text.toLowerCase().match(/\d+(?:[.,]\d+)*|[a-z]+|[\u0900-\u097f]+/g) ?? [];
  const valueOf = (w: string | undefined): number | null => {
    if (!w) return null;
    if (/^\d/.test(w)) return Number(w.replace(/,/g, ''));
    return SMALL[w] ?? TENS[w] ?? LOOSE[w] ?? (hindi || !ENGLISH_TOO.has(w) ? HINDI[w] : undefined) ?? null;
  };
  words.forEach((w, i) => {
    const v = valueOf(w);
    if (v !== null && !/^\d/.test(w)) add(v);
    // "twenty five", "two lakh", "20 k", "do hazaar paanch sau".
    if (TENS[w] && SMALL[words[i + 1]] < 10) add(TENS[w] + SMALL[words[i + 1]]);
    const scale = SCALE[w];
    if (scale && (scale > 1000 || w.length > 2 || /^\d/.test(words[i - 1] ?? ''))) {
      add(scale);
      // "do lakh": before a scale, a Hindi word is a number whatever the rest is written in.
      const before = valueOf(words[i - 1]) ?? HINDI[words[i - 1]] ?? null;
      if (before !== null) add(before * scale);
    }
  });
  // "with 4 friends" is a team of 5, and so is "4 doston ke saath".
  for (const m of text.toLowerCase().matchAll(/\bwith (?:my )?([a-z]+|\d+) (?:other |more )?(?:friends|classmates|teammates|others|colleagues|students|members)\b|\b([a-z]+|\d+) (?:doston|dosto|logon|logo) ke saath?\b/g)) {
    const others = valueOf(m[1] ?? m[2]);
    if (others !== null) add(others + 1);
  }
  // "20k", "15K+": one token.
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s?k\b/gi)) add(Number(m[1]) * 1000);
  return known;
}

/** The hours between two clock times: "8pm to 8am" is a 12-hour shift. */
function shiftLengths(source: string): Set<number> {
  const out = new Set<number>();
  for (const m of plainDigits(source).toLowerCase().matchAll(/\b(\d{1,2})(?:[:.]00)?\s?([ap])\.?m\.?\s*(?:to|till|until|se|[-–])\s*(\d{1,2})(?:[:.]00)?\s?([ap])\.?m\b/g)) {
    const at = (hour: string, half: string) => (Number(hour) % 12) + (half === 'p' ? 12 : 0);
    out.add((at(m[3], m[4]) - at(m[1], m[2]) + 24) % 24 || 24);
  }
  return out;
}

/** Numbers in the answers, in digits or as words ("three teams"), that the source doesn't give. */
export function newNumbers(outputs: readonly string[], source: string, allowed: readonly string[] = []): string[] {
  const known = knownNumbers(source);
  for (const a of allowed) known.add(Number(a));
  const shifts = shiftLengths(source);
  const out = new Set<string>();
  for (const output of outputs) {
    const text = output.replace(/\b(\d+|[a-z]+)[- ](?=(?:hours?|hrs?)\b)/gi, (all, n: string) => (shifts.has(SMALL[n.toLowerCase()] ?? Number(n)) ? '' : all));
    for (const [month] of text.matchAll(YEAR_MONTH)) if (!source.includes(month)) out.add(month);
    for (const n of numbersIn(text)) if (!known.has(Number(n))) out.add(n);
    const words = text.replace(/\[[^\][{}"]{1,40}\]/g, ' ').toLowerCase().match(/[a-z]+/g) ?? [];
    words.forEach((w, i) => {
      const tens = TENS[w] && SMALL[words[i + 1]] < 10 ? TENS[w] + SMALL[words[i + 1]] : null;
      if (tens) {
        if (!known.has(tens)) out.add(`${w}-${words[i + 1]}`);
      } else if ((SMALL[w] || TENS[w]) && !TENS[words[i - 1]] && !known.has(SMALL[w] ?? TENS[w])) out.add(w);
    });
    // "Hundreds of customers" is a number too.
    const src = source.toLowerCase();
    for (const m of text.toLowerCase().matchAll(/\b(dozens|hundreds|thousands|lakhs|crores|millions) of\b/g)) if (!src.includes(m[1])) out.add(m[0]);
  }
  return [...out];
}

/** Numbers of `original` that `improved` lost, in digits or in words. */
export function lostNumbers(original: string, improved: string): string[] {
  const have = knownNumbers(improved);
  return [...new Set(numbersIn(original))].filter((n) => !have.has(Number(n)) && !/^0/.test(n));
}

const COUNTED: Record<string, (r: ResumeContent) => number> = {
  language: (r) => r.languages.length,
  project: (r) => r.projects.length,
  certificate: (r) => r.certifications.length,
  certification: (r) => r.certifications.length,
  internship: (r) => r.experience.filter((e) => /intern/i.test(`${e.title} ${e.company}`)).length,
  role: (r) => r.experience.length,
  job: (r) => r.experience.length,
  company: (r) => r.experience.length,
  companie: (r) => r.experience.length,
  degree: (r) => r.education.length,
};

/** A number in digits or in a word, for the patterns below. */
const A_NUMBER = `\\d+(?:\\.\\d+)?|${[...Object.keys(SMALL), ...Object.keys(LOOSE)].join('|')}`;

/**
 * How long each finished job lasted, and all of them together. A job that still runs has no length:
 * the model is not told today's date.
 */
function durations(r: ResumeContent): { months: Set<number>; years: Set<number> } {
  const months = new Set<number>();
  const years = new Set<number>();
  let total = 0;
  for (const e of r.experience) {
    const [sy, sm] = e.startDate.split('-').map(Number);
    const [ey, em] = (e.endDate ?? '').split('-').map(Number);
    if (!sy || !ey) continue;
    if (!sm || !em) {
      years.add(ey - sy);
      continue;
    }
    const n = (ey - sy) * 12 + em - sm;
    total += n + 1;
    // "June to August" is two months or three, counted either way.
    for (const m of [n, n + 1, total]) {
      months.add(m);
      for (const y of [m / 12, Math.floor(m / 12), Math.round(m / 6) / 2]) years.add(y);
    }
  }
  return { months, years };
}

/** Takes out numbers that follow from the résumé itself: "four languages", "two internships", "14 months of experience". */
export function withoutTrueCounts(text: string, resume: ResumeContent): string {
  const value = (w: string) => (/^\d/.test(w) ? Number(w) : (SMALL[w.toLowerCase()] ?? LOOSE[w.toLowerCase()]));
  const { months, years } = durations(resume);
  return text
    // "two projects and" as well as "two finished projects".
    .replace(new RegExp(`\\b(${A_NUMBER})[ -]([a-z]+)(?=(?: ([a-z]+))?)`, 'gi'), (all, n: string, ...nouns: (string | undefined)[]) =>
      nouns.slice(0, 2).some((w) => w && value(n) === COUNTED[w.toLowerCase().replace(/s$/, '')]?.(resume)) ? all.slice(n.length) : all)
    .replace(new RegExp(`\\b(${A_NUMBER})\\+?[ -](month|year)s?\\b`, 'gi'), (all, n: string, unit: string) =>
      (unit.toLowerCase() === 'month' ? months : years).has(value(n)) ? all.slice(n.length) : all);
}

/** Takes out counts of what is being said: "two clear examples", "for three reasons". They claim nothing about anyone's work. */
export const withoutPartCounts = (text: string): string =>
  text.replace(
    /\b(?:two|three|four|five|[2-5])(?=(?: [a-z-]+){0,2} (?:things|reasons|points|examples|ways|steps|parts|sides|ideas|lessons|details|facts|actions|sentences|lines|questions|numbers|results)\b)/gi,
    '',
  );

// ---- names --------------------------------------------------------------------

/** Words an answer may write with a capital although the person didn't use them. */
const COMMON_NAMES = new Set(
  `i a an the ms microsoft india indian english hindi rs inr am pm ok cv iso
january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
monday tuesday wednesday thursday friday saturday sunday diwali
class ii iii iv v vi vii viii ix x xi xii`.split(/\s+/),
);
/** Units as they are written: "[X] kW". The number before one is checked as a number. */
const UNITS = new Set(['kW', 'kWh', 'kWp', 'kV', 'kVA', 'MW', 'GB', 'MB', 'Mbps', 'Hz', 'kHz', 'MHz', 'GHz', 'HP', 'mAh']);
/** Short forms people type, and the name an answer writes out. */
const SHORT_FORMS: Record<string, string> = {
  insta: 'instagram', ig: 'instagram', fb: 'facebook', yt: 'youtube', ppt: 'powerpoint', wa: 'whatsapp', js: 'javascript', blr: 'bengaluru', bangalore: 'bengaluru',
  bombay: 'mumbai', gurgaon: 'gurugram', govt: 'government', uni: 'university', clg: 'college', dept: 'department', mgmt: 'management', gsheet: 'google sheets', gsheets: 'google sheets',
  univ: 'university', univercity: 'university', acad: 'autocad', gmeet: 'google meet', hr: 'human resources', physio: 'physiotherapy', gstr: 'gst return',
  inter: 'intermediate', ca: 'chartered accountant accountancy', sem: 'semester', maths: 'mathematics', eng: 'english', gnm: 'general nursing midwifery', bp: 'blood pressure',
  mysore: 'mysuru', mangalore: 'mangaluru', calicut: 'kozhikode', cochin: 'kochi', trivandrum: 'thiruvananthapuram', vizag: 'visakhapatnam', baroda: 'vadodara', calcutta: 'kolkata', madras: 'chennai', hyd: 'hyderabad',
  // Degrees and branches: "B.Com" is commerce, "diploma mechanical" is mechanical engineering.
  btech: 'b.tech bachelor technology engineering', 'b.tech': 'bachelor technology engineering', be: 'b.e', 'b.e': 'bachelor engineering', ba: 'bachelor arts', engg: 'engineering', mechanical: 'engineering', mech: 'mechanical engineering', civil: 'engineering', electrical: 'engineering',
  cse: 'computer science engineering', cs: 'computer science', ece: 'electronics communication engineering', bcom: 'b.com bachelor commerce', 'b.com': 'bachelor commerce', bsc: 'b.sc bachelor science', 'b.sc': 'bachelor science',
  bba: 'bachelor business administration', mba: 'master business administration', bca: 'bachelor computer applications', mca: 'master computer applications', 'b.pharm': 'bachelor pharmacy', 'b.ed': 'bachelor education',
  'll.b': 'bachelor law', llb: 'bachelor law', bhm: 'bachelor hotel management',
};

/** Words with a capital inside a sentence: people, companies, places, tools, methods. Sentence openings don't count. */
export function namesIn(text: string): string[] {
  const plain = text.replace(/\[[^\][{}"]{1,40}\]/g, ' ').replace(/[`*=]/g, ' ');
  const out: string[] = [];
  // A comma in a number or a name like "Node.js" stays inside; a slash or dash splits.
  for (const m of plain.matchAll(/[A-Za-z][A-Za-z0-9+#&.]*(?:['’][a-z]+)?/g)) {
    const before = plain.slice(0, m.index).trimEnd();
    if (!before || /[.!?:;•|\n"“(]$/.test(before) || /(^|\n)\s*[-–—]$/.test(before)) continue;
    const w = m[0].replace(/['’][a-z]+$/, '').replace(/[.&]+$/, '');
    if (/[A-Z]/.test(w) && w.length > 1 && !UNITS.has(w)) out.push(w);
  }
  return out;
}

/** The source with its short forms written out as well ("govt" also says "government"). */
export function writtenOut(source: string): string {
  const typed = source.toLowerCase();
  return `${typed} ${(typed.match(/[a-z0-9+#.&]+/g) ?? []).map((w) => SHORT_FORMS[w.replace(/\.+$/, '')] ?? '').join(' ')}`;
}

const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'the', 'to', 'with']);
/** The first letters of the words that count: "Food Safety and Standards Authority of India" → "fssai". */
const initialsOf = (words: readonly string[]) => words.filter((w) => !SMALL_WORDS.has(w)).map((w) => w[0]).join('');

/** Words of names that write out a short form of the source: "National Service Scheme" where the person wrote "NSS". */
function spelledOut(text: string, known: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const [run] of text.matchAll(/\b[A-Z][a-z]+(?:\s+(?:(?:and|at|for|in|of|the|to)\s+)*[A-Z][a-z]+)+/g)) {
    const words = run.toLowerCase().split(/\s+/);
    for (let i = 0; i < words.length; i++)
      for (let end = i + 3; end <= words.length; end++) {
        const short = initialsOf(words.slice(i, end));
        if (short.length >= 3 && known.has(short)) words.slice(i, end).forEach((w) => out.add(w));
      }
  }
  return out;
}

/** Words of a kind of work written like a name, where the person did that work: "Bank Reconciliation" for matching bank statements with the books. */
function workNamed(text: string, source: string): Set<string> {
  const out = new Set<string>();
  for (const [run] of text.matchAll(/\b[A-Z][a-z]+(?: (?:and |& )?[A-Z][a-z]+)*/g)) {
    const words = run.split(' ');
    for (let i = 0; i < words.length; i++)
      for (let end = i + 1; end <= Math.min(words.length, i + 4); end++)
        if (shownByWork(words.slice(i, end).join(' '), source)) words.slice(i, end).forEach((w) => out.add(w.toLowerCase()));
  }
  return out;
}

/** Names in the answers that the source doesn't have, in any spelling the skill list knows. */
export function newNames(outputs: readonly string[], source: string, allowed: readonly string[] = []): string[] {
  const src = writtenOut(`${source}\n${allowed.join('\n')}`);
  const words = new Set((src.match(/[a-z0-9+#.&]+/g) ?? []).flatMap((w) => [w, w.replace(/[^a-z0-9+#]/g, '')]));
  const squashed = src.replace(/[^a-z0-9+#]/g, '');
  const initials = initialsOf(src.match(/[a-z]+/g) ?? []);
  const matcher = createSkillMatcher([], src);
  const out = new Set<string>();
  for (const text of outputs) {
    const inFull = spelledOut(text, words);
    const work = workNamed(text, source);
    // Known skills, under any of their names ("js" → JavaScript): those the source shows, and those it doesn't.
    const known = findCatalogSkills(text);
    const supported = new Set(known.filter((h) => matcher.has(h.name)).flatMap((h) => normalizeWords(h.name)));
    const missing = new Set(known.filter((h) => !matcher.has(h.name)).flatMap((h) => normalizeWords(h.name)));
    for (const name of namesIn(text)) {
      const plain = name.toLowerCase().replace(/[^a-z0-9+#]/g, '');
      const singular = plain.replace(/s$/, '');
      if ([plain, singular].some((w) => COMMON_NAMES.has(w) || words.has(w) || inFull.has(w) || work.has(w))) continue;
      const parts = normalizeWords(name);
      if (parts.length && parts.every((w) => supported.has(w))) continue;
      if (!parts.some((w) => missing.has(w))) {
        // "BLS" for "basic life support".
        if (/^[A-Z]{3,6}$/.test(name) && initials.includes(plain)) continue;
        // "PowerBI" for "power bi", "Postgres" for "postgresql" and the other way round. Never for a
        // known skill: "JavaScript" doesn't show Java, and "sales" doesn't show Salesforce.
        if (plain.length >= 3 && (squashed.includes(plain) || squashed.includes(singular))) continue;
        if ([...words].some((w) => w.length >= 5 && plain.startsWith(w) && plain.length - w.length <= 3)) continue;
      }
      out.add(name);
    }
  }
  return [...out];
}

/**
 * Skills listed for someone that their material doesn't show. A known tool or method must be named, or
 * shown by the work; anything else must be shown by it or share at least one word ("House Wiring" from "ghar ki wiring").
 */
export function newSkills(items: readonly string[], source: string, allowed: readonly string[] = []): string[] {
  const src = writtenOut(`${source}\n${allowed.join('\n')}`);
  // Words in another script can't be compared with English ones, so there only tools are checked.
  const otherScript = INDIC.test(source);
  const matcher = createSkillMatcher([], src);
  const said = [...new Set(wordsOf(src).map(stem))];
  const related = (word: string) => {
    const w = stem(word);
    return said.some((x) => x === w || (w.length >= 3 && x.length >= 3 && (x.startsWith(w) || w.startsWith(x))));
  };
  return items.filter((item) => {
    const words = wordsOf(item);
    if (words.every(related) || shownByWork(item, src)) return false;
    const tools = findCatalogSkills(item).filter((h) => h.kind === 'T' && !matcher.has(h.name) && !shownByWork(h.name, src));
    return tools.length > 0 || (!otherScript && !words.some((w) => w.length >= 3 && related(w)));
  });
}

// ---- language -----------------------------------------------------------------

/** Hindi words in Roman letters that are not English words too. */
const HINDI_WORDS = new Set(
  `hai hain hoon kiya kiye karta karti karte karna kaam raha rahi rahe aur nahi nahin tha thi mein maine mera meri humne humara humari apna apni wala wale wali
bhi banaya banayi banata banati diya diye liya gaya gayi gaye hota hoti saal mahine mahina roz bahut thoda accha acha phir lekin toh jab kyunki liye unko usko sabse
sikha seekha sikhaya padhai padha padhaya dukaan dukan gaon ghar logon paisa paise bola bolte aata aati jaata chala kuch pehle baad dekha`.split(/\s+/),
);
const INDIC = /[\u0900-\u0dff]+/;

/** Hindi (or another Indian language) in a text: words in Roman letters, or any Indian script. */
export function hindiIn(text: string): string[] {
  const roman = (text.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => HINDI_WORDS.has(w));
  return [...new Set([...roman, ...(text.match(INDIC) ?? [])])];
}

/** Whether a text is written in Hindi or Hinglish (two such words are enough). */
export const isHindi = (text: string) => INDIC.test(text) || hindiIn(text).length >= 2;

// ---- tone ---------------------------------------------------------------------

/** Phrases the résumé prompts forbid. */
const CLICHES = /\b(hard[- ]?working|go[- ]getter|passionate|dynamic (individual|professional|team player)|seeking a challenging|challenging position|self[- ]motivated|results[- ]driven|results[- ]oriented|proven track record|team player with|highly motivated)\b/gi;
export const clichesIn = (text: string): string[] => [...new Set((text.match(CLICHES) ?? []).map((s) => s.toLowerCase()))];

/** "Responsible for", "Worked on": openings the bullet prompts forbid. "Assisted 40 customers" says who and how many, so it is none. */
export const weakOpening = (bullet: string) =>
  /^(responsible for|worked on|(helped|assisted)(?! (?:over |about |up to )?(?:\d|\[))|did|was |handled the responsibility)\b/i.test(bullet.trim());
