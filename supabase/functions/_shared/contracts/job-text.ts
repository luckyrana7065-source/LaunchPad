// Reads the structure of a job post: which lines ask for something, which describe the work, and
// which only talk about the company. Pure rules, so the same post is always read the same way.
// Used to settle what a post asks for (job-from-screenshot/ground.ts) and by Job Fit.

export type PostSection = 'required' | 'preferred' | 'experience' | 'company' | 'other';

/** One sentence or list entry of a post. `head` is the "MS Excel" of "MS Excel: pivot tables". */
export type PostLine = { section: PostSection; text: string; head: string | null };

// The first match wins. Tested on short lines and on what comes before a colon.
const HEADINGS: [PostSection, RegExp][] = [
  ['other', /^about (the |this )?(job|role|position|opportunity|work)\b/i],
  [
    'company',
    /^(about\b|who we are|what (we offer|you.{0,8}get|we.{0,6}provide)|(key |employee |additional )?(benefits?|perks)\b|why (join|work|us|choose)|our (culture|values|mission|story|people|commitment)|life at|equal (opportunity|employment)|diversity|disclaimer|company (profile|overview|description|name)|how to apply|compensation|salary)/i,
  ],
  ['preferred', /^(good|nice) to have|^(preferred|desirable|desired) (skills?|qualifications?|experience)|^preferred\b|^bonus|^desirable|^(it'?s )?a plus|^brownie/i],
  ['experience', /^((work|total|relevant|professional|required|minimum|years of|prior) )*experience( required| needed| level| range)?$/i],
  [
    'required',
    /^(key |core |technical |required |must[ -]have |mandatory |basic |minimum |you |your |essential |to |desired )*(requirements?|skills?|qualif(y|ications?)|must[ -]haves?|competenc(y|ies)|tech(nology)? stack|tools|eligibility|candidate profile)\b|^what (you|we).{0,12}(need|bring|look(ing)? for)|^who you are|^who can apply/i,
  ],
  [
    'other',
    /^(the |your |key |job |role |main |primary )*(opportunity|responsibilit(y|ies)|duties|role|summary|overview|purpose|position|job|description|job description)\b|^what you.{0,8}do|^(education|location|employment type|job type|department|industry)\b/i,
  ],
];
const HEADING_MAX_WORDS = 8;
const BULLET = /^[\s•·▪●*\-–—✓➤>◦○]+/;

/** Company talk and character traits, wherever they stand: "agile, curious, mindful" is not the Agile method. */
const TALK =
  /\b(global leader|we believe|our (people|mission|culture|values|employees|purpose)|equal opportunity|we are (committed|one of|proud|a leading|a global)|better working world)\b/i;
const TRAITS =
  /\b(curious|mindful|passionate|self[- ]starters?|go[- ]getters?|positive (energy|attitude)|energetic|adaptable|enthusiastic|people (who|with the ability))\b/i;

/** Which section a heading ("Requirements", "About the role") opens, or undefined if it isn't one. */
export function headingOf(title: string): PostSection | undefined {
  if (title.split(/\s+/).length > HEADING_MAX_WORDS) return undefined;
  return HEADINGS.find(([, re]) => re.test(title))?.[0];
}

/** A line this long that stops mid-sentence was cut by the width of a phone screen. */
const WRAPPED_AT = 25;

/** Joins lines a screenshot's transcription broke where the screen did: "cross-" / "functional teams". */
export function unwrap(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n').map((l) => l.trim())) {
    const last = out.at(-1);
    const openBracket = last !== undefined && last.lastIndexOf('(') > last.lastIndexOf(')');
    const long = last !== undefined && last.length >= WRAPPED_AT && !/[.:;!?]$/.test(last);
    const unfinished = last !== undefined && (openBracket || /(,|\/|&|\s(or|and|with|in|of))$/i.test(last));
    if (last && line && !BULLET.test(line) && (unfinished || (long && /^\p{Ll}/u.test(line)))) out[out.length - 1] = last.endsWith('-') ? last + line : `${last} ${line}`;
    else out.push(line);
  }
  return out;
}

/** The post, sentence by sentence, each under the section it stands in. */
export function postLines(text: string | null | undefined): PostLine[] {
  const out: PostLine[] = [];
  let section: PostSection = 'other';
  for (const raw of unwrap(text ?? '')) {
    const line = raw.replace(BULLET, '').trim();
    if (!line) continue;
    const bare = line.replace(/\s*[:\-–]\s*$/, '');
    const whole = /[,.;]/.test(bare) || bare.includes(': ') ? undefined : headingOf(bare);
    if (whole) {
      section = whole;
      continue;
    }
    line.split(/(?<=[\p{L}\d)+])[.;]\s+(?=\p{Lu})/u).forEach((sentence, i) => {
      // "Skills: Python, SQL" is a heading and its content. Later in a line it covers its own sentence only.
      const m = /^([^:]{2,60}?)\s*:\s+(.+)$/s.exec(sentence.trim());
      const named = m ? headingOf(m[1]) : undefined;
      if (named && i === 0) section = named;
      const body = (named ? m![2] : sentence).trim();
      if (body) out.push({ section: named ?? section, text: body, head: m && !named ? m[1] : null });
    });
  }
  return out;
}

/** Whether a sentence says something about the job, not about the company or the person's character. */
export const aboutTheJob = (l: PostLine) => l.section !== 'company' && !TALK.test(l.text) && !TRAITS.test(l.text);

/** Less than this left means the headings misled us: the whole text is used. */
const MIN_ASKING_CHARS = 60;

/**
 * The post without its company talk, benefits and character traits. A pasted page has all of them
 * and a screenshot often none, and they say nothing about what the job needs.
 */
export function jobPart(text: string | null | undefined): string {
  const full = (text ?? '').trim();
  const kept = postLines(full).filter(aboutTheJob).map((l) => l.text).join('\n');
  return kept.length >= Math.min(MIN_ASKING_CHARS, full.length / 2) ? kept : full;
}
