// Pulls the keywords an ATS would look for out of a job description. Pure and
// deterministic. Used by Job Fit (Kw component) and by the ATS engine when a
// résumé is tailored to a job. Re-exported from job-fit.ts as extractJdKeywords.
import { normalizeWords, scanCatalog } from './skill-match.ts';

/** At most this many keywords are kept, so coverage is about the terms that matter. */
export const JD_KEYWORD_LIMIT = 25;

/**
 * Ranking points. A term the skills catalog recognizes is almost always
 * something a recruiter screens for, so it starts well ahead of unknown terms.
 * Soft skills and spoken languages are real requirements but ATS filters rarely
 * key on them, so they rank below tools and domains.
 */
const CATALOG_BONUS = 3;
const SOFT_SKILL_PENALTY = 1.5;
/** Unknown terms in ALL CAPS or MixedCase (KYC, HubSpot, SAP S4) look like tools. */
const TOOL_LIKE_BONUS = 1.5;
/** Each extra word in an unknown phrase makes it more specific. */
const PHRASE_BONUS = 0.5;
/** An unknown term needs at least this score (two mentions, or one tool-like mention). */
const UNKNOWN_MIN_SCORE = 2;

// English function words plus words every job post uses that say nothing about
// the skill being hired for. Stemmed the same way as the matcher (no plural s).
const STOPWORDS = new Set(
  `a about above across after again against all also am an and any are as at be because been before being below
between both but by can could did do doe doing down during each etc few for from further had ha have having he her
here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off
on once only or other our ours ourselves out over own same she should so some such than that the their theirs them
themselves then there these they thi those through to too under until up very wa we were what when where which while
who whom why will with would you your yours yourself yourselves must may might shall within per via etc eg ie e g i e
ability able strong good great excellent solid sound proven demonstrated basic advanced deep hand handson working
knowledge understanding familiarity familiar experience experienced year yr month day week time full part plus
candidate applicant fresher graduate degree bachelor master education qualification requirement required require
preferred preferably prefer mandatory must desirable desired nice ideal ideally responsibility responsible role
job position opening opportunity company organization organisation team member people person individual looking
seeking join work working like help ensure use using used based across related relevant other new high highly well
key core main various multiple different including include includes etc need needed need skill skilled competency
expertise expert proficiency proficient level min max minimum maximum least salary ctc lpa annum package compensation
benefit perk location office remote hybrid onsite site city india apply application hiring hire immediate joiner
notice period shift day night week weekend about description detail details profile summary overview industry type
employment permanent contract internship intern stipend culture environment growth career fast paced dynamic
passionate motivated self starter player detail oriented attitude mindset learn learning eager willing quick
communicate excellent effectively effective efficient efficiently best world class leading top global
develop build create manage support maintain perform provide prepare handle coordinate assist conduct identify
improve drive deliver own collaborate partner work make take get give keep run write read understand analyze analyse
bengaluru bangalore mumbai delhi new ncr gurugram gurgaon noida pune hyderabad chennai kolkata ahmedabad jaipur kochi
lucknow chandigarh indore bhubaneswar coimbatore nagpur thane navi`.split(/\s+/),
);

type Candidate = { text: string; score: number; first: number; words: string[]; count: number; catalog: boolean };

type Token = { word: string; raw: string; breakBefore: boolean };

/** Raw chunks split on whitespace and punctuation; each chunk normalized into words. */
function tokenize(text: string): Token[] {
  const out: Token[] = [];
  const re = /[^\s,;:()[\]{}!?"“”‘’|•·]+/g;
  let last = 0;
  let pendingBreak = true;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const sep = text.slice(last, m.index);
    if (/[,;:()[\]{}!?|•·\n]/.test(sep)) pendingBreak = true;
    last = m.index + m[0].length;
    let raw = m[0];
    const endsSentence = raw.length > 1 && raw.endsWith('.');
    raw = raw.replace(/\.+$/, '');
    const words = normalizeWords(raw);
    words.forEach((word, i) => {
      out.push({ word, raw: words.length === 1 ? raw : raw.split(/[^A-Za-z0-9+#]+/).filter(Boolean)[i] ?? word, breakBefore: pendingBreak && i === 0 });
      pendingBreak = false;
    });
    if (endsSentence) pendingBreak = true;
  }
  return out;
}

function toolLike(raw: string): boolean {
  if (/[+#]/.test(raw)) return true;
  if (/^[A-Z0-9]{2,6}$/.test(raw) && /[A-Z]/.test(raw)) return true; // KYC, SAP, S4
  return /[a-z][A-Z]/.test(raw); // HubSpot, PowerApps
}

/**
 * Top job-description keywords, best first, at most JD_KEYWORD_LIMIT.
 *
 * 1. Every skill from the catalog named in the text (aliases resolved to the
 *    catalog name: "MS Excel" → "Microsoft Excel").
 * 2. Other 1–3-word phrases made only of non-stopwords inside one clause, kept
 *    when they repeat; single words are also kept when they look like a tool
 *    name (acronym, MixedCase, + or #).
 * Ranked by: catalog bonus + mentions + tool-like bonus + phrase bonus, ties
 * broken by first position, so the result is deterministic.
 */
export function extractJdKeywords(descriptionText: string | null | undefined): string[] {
  const text = (descriptionText ?? '').trim();
  if (!text) return [];
  const tokens = tokenize(text);
  const words = tokens.map((t) => t.word);
  const { hits, used } = scanCatalog(words);

  const candidates: Candidate[] = hits.map((h) => ({
    text: h.name,
    score: CATALOG_BONUS + h.count - (h.kind === 'S' ? SOFT_SKILL_PENALTY : 0),
    first: h.first,
    words: [],
    count: h.count,
    catalog: true,
  }));

  // Unknown n-grams.
  const grams = new Map<string, Candidate & { toolLike: boolean }>();
  for (let i = 0; i < tokens.length; i++) {
    for (let n = 1; n <= 3 && i + n <= tokens.length; n++) {
      const slice = tokens.slice(i, i + n);
      if (slice.some((t, k) => (k > 0 && t.breakBefore) || used[i + k])) break;
      if (slice.some((t) => STOPWORDS.has(t.word) || /^\d+$/.test(t.word) || t.word.length < 2)) break;
      const key = slice.map((t) => t.word).join(' ');
      const tl = slice.every((t) => toolLike(t.raw));
      const prev = grams.get(key);
      if (prev) {
        prev.count += 1;
        prev.toolLike = prev.toolLike || tl;
      } else {
        grams.set(key, {
          text: slice.map((t) => t.raw).join(' '),
          score: 0,
          first: i,
          words: slice.map((t) => t.word),
          count: 1,
          catalog: false,
          toolLike: tl,
        });
      }
    }
  }
  const unknown = [...grams.values()]
    .map((g) => ({ ...g, score: g.count + (g.toolLike ? TOOL_LIKE_BONUS : 0) + (g.words.length - 1) * PHRASE_BONUS }))
    .filter((g) => g.score >= UNKNOWN_MIN_SCORE && (g.count >= 2 || (g.toolLike && g.words.length === 1)));

  // Drop a phrase when a longer phrase containing it is just as frequent
  // ("customer lifetime" inside "customer lifetime value").
  const kept = unknown.filter(
    (g) =>
      !unknown.some(
        (o) => o !== g && o.words.length > g.words.length && o.count >= g.count && ` ${o.words.join(' ')} `.includes(` ${g.words.join(' ')} `),
      ),
  );

  const all = [...candidates, ...kept].sort((a, b) => b.score - a.score || a.first - b.first || a.text.localeCompare(b.text));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of all) {
    const k = c.text.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c.text);
    if (out.length >= JD_KEYWORD_LIMIT) break;
  }
  return out;
}
