// Reads what is done to what in one line of a résumé: "Handled cash and stock for two shops" is
// handled → cash, stock. Word lists, not a grammar: the lines are short, often notes or Hinglish, and
// what can't be read counts as not said. plain-work.ts uses it, so "Junior accountant, handled GST
// returns" is no team management, although "junior" and "handled" are both there.

const set = (words: string) => new Set(words.trim().split(/\s+/));

// ---- word forms ---------------------------------------------------------------

/** Other forms of a word, by the form the table uses. */
const FORMS = `analyse analysis|assemble assembly|bring brought|build built|buy bought|collect collection|coordinate coordination|cv cvs|deal dealt|deliver delivery deliveries|document documentation
draw drew drawn|drive drove driven|enter entry entries|feed fed|find found|get got|give gave given|hold held|inspect inspection|install installation installations|keep kept|kind types|lead led
maintain maintenance|make made|measure measurement measurements|meet met|operate operation operations|pc pcs|prepare preparation|run ran|sale sales|sell sold|send sent|shelf shelves|speak spoke spoken
supervise supervision|take took taken|teach taught|tell told|translate translation|write wrote written
clean saaf safai|customer grahak|damage kharab|help madad|separate alag|shop dukaan dukan|talk baat`;
/** Hinglish verbs, as many people write their notes. What is done comes before them: "stock dekhta tha". */
const HINGLISH = `count gina ginta ginti ginte|handle sambhala sambhali sambhalta sambhalti|keep rakha rakhi rakhe rakhta rakhti rakhte|look dekha dekhi dekhta dekhti dekhte dekhbhal
make banaya banayi banaye banata banati banate|run chalaya chalata chalati chalate|sell becha bechta bechti bechte|send bheja bhejta bhejti|stitch silta silti silte silai
teach sikhaya sikhata sikhati sikhate padhaya padhata padhati padhate|write likha likhta likhti likhte`;
const rowsOf = (forms: string) => forms.split(/[|\n]/).flatMap((row) => row.trim().split(' ').map((form, _i, [base]) => [form, base] as const));
const BASE = new Map([...rowsOf(FORMS), ...rowsOf(HINGLISH)]);
const HINGLISH_VERBS = new Set(rowsOf(HINGLISH).filter(([form, base]) => form !== base).map(([form]) => form));

/** "scheduled", "schedules" and "scheduling" share a stem; so do "planned" and "plan", "families" and "family", "organise" and "organize". */
export function stem(word: string): string {
  const base = BASE.get(word) ?? word.replace(/i(es|ed)$/, 'y');
  const cut = base.replace(/(ings?|ed|es|(?<!s)s|e)$/, '');
  return (cut.length >= 3 ? cut : base).replace(/([^aeiouls])\1$/, '$1').replace(/([iy])s$/, '$1z');
}
const stems = (words: string) => new Set([...set(words)].map(stem));

const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Lower-case words, without accents: "Résumés" is "resumes". */
export const wordsOf = (s: string): string[] => plain(s).match(/[a-z0-9]+/g) ?? [];

// ---- reading a line -----------------------------------------------------------

/** Set phrases that mean something else than their words, and what they are read as. */
const PHRASES: readonly (readonly [RegExp, string])[] = [
  // What somebody else did: "a workshop conducted by IIT Bombay". "Stitched by hand" is the person's own.
  [/\b(?:\w+(?:ed|en)|built|held|kept|led|made|run|sent|taught) by\b(?! (?:me|myself|us|hand|phone|email|mail|post|\w+ing)\b)/g, ' '],
  [/\bunder (?:the |a )?(?:\w+ )?(?:supervision|guidance|training)\b/g, ' '],
  [/\bno [a-z]+/g, ' '],
  // A title says it: "Team Leader, Concentrix". "Reported to the team lead" is about somebody else.
  [/^\W*(?:(?:senior|assistant|deputy|production|warehouse|kitchen|security|sales|site|shift|floor|store|line) ){0,2}(?:team lead(?:er)?|supervisor|(?:shift|floor|store|site|line) (?:lead(?:er)?|in-?charge|manager))(?=\s*(?:[,|:–—(]|- |at |$))/, 'managed team'],
  [/\b(?:team|shift|project|tech|technical|sales|group) lead(?:er)?s?\b(?! (?:ki|kiya|kar\w*)\b)/g, 'boss'],
  [/\bguest (?:lectures?|speakers?|talks?|sessions?|faculty)\b/g, 'lecture'],
  [/\bstock (?:market|prices?|exchange|trading|brok\w+)\b/g, 'shares'],
  [/\bcash (?:prizes?|awards?|rewards?)\b/g, 'prize'],
  [/\bblood donations?\b/g, 'blood'],
  [/\b\d+ ?(?:%|percent) attendance\b|\bmarks\b/g, 'score'],
  [/\b(?:took|take|taken|taking) part\b/g, 'participated'],
  [/\bfollow(?:ed|ing|s)?[ -]?ups?\b/g, 'followup'],
  [/\bpick(?:ed|ing|s)?[ -]up\b/g, 'pickup'],
  [/\bhand(?:ed|ing|s)? over\b/g, 'dispense'],
  [/\bin[ -]charge\b/g, 'incharge'],
  [/\bwires?\b/g, 'cable'],
  [/\b(?:every|each|per|an?|one) (?:day|week|month|year|hour|shift|morning|evening|night)\b(?! of)/g, 'daily'],
  // "Up to 40", "over 40" and "30 to 40 customers" are 40 customers; "walk-in" is one word, and so is 60,000.
  [/\b(?:up to|upto|more than|less than|at least|on average|as many as)\b|\b(?:over|about|around|nearly|almost) (?=\d)/g, ' '],
  [/([a-z])-(?=(?:in|up|out|off|on|to)\b)/g, '$1'],
  [/(\d),(?=\d)/g, '$1'],
  [/\b\d+ ?(?:to|-|–) ?(?=\d)/g, ''],
];

/** Far more than any bullet has; it keeps one endless line from taking long. */
const MAX_WORDS = 300;

export type Line = { readonly words: readonly string[]; readonly stems: readonly string[] };

/** The words of one line, with "," where it breaks. */
export function readLine(line: string): Line {
  const said = PHRASES.reduce((s, [from, to]) => s.replace(from, to), plain(line));
  const words = said.replace(/&/g, ' and ').replace(/\s[-–—]+\s|[;:()|/]/g, ' , ').match(/[a-z0-9]+|,/g)?.slice(0, MAX_WORDS) ?? [];
  return { words, stems: words.map(stem) };
}

/** Lists go on after these: "cash, stock and billing". */
const LIST = set(', and or aur');
/** Verbs that start something new after "and" or a comma: "handled billing and helped staff". */
const VERBS = set(`am are assist assisted attend began bought brought build built came check clean collect cook count cut did do drove ensure felt found gave get give go got guide handle had has have heard held help inspect
is keep kept learnt led load maintain made make manage met operate pack prepare ran repair run saw sell send sent serve sold solve spoke stood supervise take taught teach told took train was went were won write wrote`);
const isVerb = (w: string | undefined) => w !== undefined && (VERBS.has(w) || HINGLISH_VERBS.has(w) || (/^\w{2,}ed$/.test(w) && !/^(?:need|feed|seed|speed|shed|weed)$/.test(w)));
const isPast = (w: string) => /ed$|^(?:built|given|held|kept|made|run|sent|taken|taught|told|written)$/.test(w);
/** Hinglish helpers after a verb: "handle karta tha". What it is done to comes before it. */
const HELPERS = set('kiya kiye ki kari karta karti karte karna karne kar karke karwata karwati karwaya raha rahi rahe hai hain hoon tha thi di diya dete deta deti leta leti lete liya gaya gayi');
/** Words that end what a verb is done to: "managed payroll | for 40 staff". */
const ENDS = set(`about across after against among as at because before between by during for from how if in inside into like near next of on onto outside since so than that through till to under until using via when where which while who
with within without am are has have had is was were ka ke ki me mein pe par se tak wala wale wali`);
/** Words that say nothing about it: "a", "all the", "daily". */
const SKIP = set('a all an any bhi daily each every her hi his its ko monthly my one our own per regularly sab some the their weekly yearly');
/** "Of" goes on after these: "a team of 12 guards", "3 years of sales data". */
const OF_GOES_ON = stems('batch crew day group hour kind line lot month number pair range set shift sort team type unit variety version week work year');
/** Prepositions that belong to a verb: "looked after 12 patients", "talked to customers". */
const BELONGS: Readonly<Record<string, ReadonlySet<string> | 'any'>> = {
  after: stems('look'), for: stems('care followup responsible search'), in: stems('check fill'), of: 'any', on: stems('followup work'), out: 'any', over: stems('look'),
  to: stems('attend explain listen reply respond speak talk'), up: 'any', with: stems('coordinate deal followup negotiate speak talk'),
};
const belongs = (word: string | undefined, verb: string) => {
  const verbs = word !== undefined && Object.hasOwn(BELONGS, word) ? BELONGS[word] : null;
  return verbs === 'any' || Boolean(verbs?.has(verb));
};
/** Words for people at work. Before "trained" or "managed" they are usually whoever wrote the line: "Staff nurse trained in BLS". */
export const PEOPLE = 'agent associate colleague cook crew employee executive fresher guard helper intern joiner junior labour labourer member nurse operator rider staff teammate technician trainee volunteer waiter worker';
const PEOPLE_STEMS = stems(PEOPLE);
/** What follows is not the person's own work: they were there, they learned it, or it was given to them. */
const TOOK_PART = /^(?:attend(?:ed|ing)?|participat(?:ed|ing)|won|win|clear(?:ed)?|pass(?:ed)?|learn(?:t|ed|ing)?|stud(?:y|ied|ying)|watch(?:ed|ing)?|receiv(?:ed|ing|e)|got|get|getting|saw|seen|observ(?:ed|ing)|enrolled|selected|certified|underwent|seekha|seekhi|sikha)$/;

/** Whether the word at `at` is the person's own doing: not after "attended", "learned" or "won" in the same part of the line. */
export function ownWork({ words }: Line, at: number): boolean {
  for (let i = at - 1; i >= 0; i--) {
    if (LIST.has(words[i]) && (i + 1 === at || isVerb(words[i + 1]))) return true;
    if (TOOK_PART.test(words[i])) return false;
  }
  return true;
}

/** One thing a verb is done to. `whole`: the thing itself ("managed 12 staff"), not something of it ("managed staff records"). */
export type Thing = { readonly stem: string; readonly whole: boolean };

/** What the verb at `at` is done to: "Handled cash and stock for two shops" → cash, stock. */
export function doneTo({ words, stems: said }: Line, at: number): Thing[] {
  const out: Thing[] = [];
  const endsHere = (w: string | undefined) => w === undefined || LIST.has(w) || ENDS.has(w) || SKIP.has(w) || HELPERS.has(w) || isVerb(w) || /^\d|ly$|^(?:day|night|morning|evening|[a-e])$/.test(w);
  const verb = said[at];
  const comesBefore = HINGLISH_VERBS.has(words[at]) || HELPERS.has(words[at + 1]) || HINGLISH_VERBS.has(words[at + 1]);

  let i = at + 1;
  while (belongs(words[i], verb)) i++;
  for (; !comesBefore && i < words.length && out.length < 10; i++) {
    const w = words[i];
    if (LIST.has(w)) {
      const another = isVerb(words[i + 1]);
      if (another && out.length > 0) break;
      // "Washing, cleaning and cutting vegetables": all three are done to them.
      if (out.length === 0 && (another || /ing$/.test(words[i + 1] ?? ''))) i++;
      // "Stock check and packing": what comes next is something else.
      else if (i === at + 1) break;
    } else if (w === 'of' && OF_GOES_ON.has(said[i - 1])) continue;
    else if (ENDS.has(w)) break;
    else if (!SKIP.has(w)) out.push({ stem: said[i], whole: endsHere(words[i + 1]) });
  }
  // "Training" with nothing after it may be training they had. "Checking of stock" can also have it on both sides.
  if ((out.length > 0 && words[at + 1] !== 'of') || words[at] === 'training') return out;

  // Nothing after it, so it comes before: "payments collected", "customer handling", "cash sambhalta tha".
  const passive = !comesBefore && isPast(words[at]);
  const before: Thing[] = [];
  for (let k = at - 1; k >= 0 && at - k < 9; k--) {
    const w = words[k];
    if (k === at - 1 && (/^k[aei]$/.test(w) || (w === 'se' && verb === 'talk'))) continue;
    if (w === ',' && (passive || !comesBefore)) break;
    // "Records of attendance maintained" is about the records; "bill Tally mein enter karta tha" about the bills.
    if (w === 'of' && passive) before.length = 0;
    if ((w === 'of' && passive) || (comesBefore && /^(?:mein?|pe|par|se)$/.test(w) && k--)) continue;
    // "Attended a workshop conducted at IIT": something else is the verb here.
    if (passive && isVerb(w)) return out;
    if (ENDS.has(w) || HELPERS.has(w) || isVerb(w)) break;
    if (LIST.has(w) || SKIP.has(w) || (passive && PEOPLE_STEMS.has(said[k]))) continue;
    before.push({ stem: said[k], whole: k === at - 1 || endsHere(words[k + 1]) });
  }
  return [...out, ...before];
}
