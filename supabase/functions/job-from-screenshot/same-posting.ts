// Whether two readings are of the same posting, and the one job they make together. A screenshot
// and the pasted text of a post rarely show the same things ("Pune" and "Pune, Maharashtra, India",
// or no company at all), so an exact key alone would save them as two jobs with two scores.
import { samePlace } from '../_shared/contracts/job-fit.ts';
import { canonical } from './fingerprint.ts';
import { type NormalizedJob, UNTITLED_ROLE } from './normalize.ts';

/** Words of a company name that some readings show and others don't. */
const LEGAL_WORDS = new Set(['pvt', 'private', 'ltd', 'limited', 'llp', 'inc', 'llc', 'corp', 'corporation', 'co', 'company', 'india', 'the']);
const PHRASE_WORDS = 4;
/** Fewer phrases than this is a header or a snippet: too little to compare postings by. */
const THIN_PHRASES = 25;
/** Share of the shorter text's phrases that are also in the longer one. */
const SAME_TEXT = 0.75;
const SIMILAR_TEXT = 0.5;
/** A reading this much longer than the other shows more of the posting. */
const FULLER = 1.25;

const words = (s: string | null | undefined) => canonical(s).split(' ').filter(Boolean);
const titleWords = (s: string) => (s === UNTITLED_ROLE ? [] : words(s));
const companyWords = (s: string | null) => words(s).filter((w) => !LEGAL_WORDS.has(w));
/** Every word of the shorter one is in the longer one. True when either is empty (not shown). */
const agrees = (a: string[], b: string[]) => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.every((w) => long.includes(w));
};

function phrases(text: string | null): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + PHRASE_WORDS <= w.length; i++) out.add(w.slice(i, i + PHRASE_WORDS).join(' '));
  return out;
}

/** How much of the shorter text is in the longer one (0..1); null when either is too thin to tell. */
export function textOverlap(a: string | null, b: string | null): number | null {
  const [pa, pb] = [phrases(a), phrases(b)];
  const [short, long] = pa.size <= pb.size ? [pa, pb] : [pb, pa];
  if (short.size < THIN_PHRASES) return null;
  let shared = 0;
  for (const p of short) if (long.has(p)) shared++;
  return shared / short.size;
}

export function samePosting(a: NormalizedJob, b: NormalizedJob): boolean {
  const [ta, tb] = [titleWords(a.title), titleWords(b.title)];
  const [ca, cb] = [companyWords(a.company_name), companyWords(b.company_name)];
  // Anything both show has to agree: the same text for another city or level is another job.
  if (!agrees(ta, tb) || !agrees(ca, cb)) return false;
  if (samePlace(a.location, b.location) === false) return false;
  if (a.experience_min != null && b.experience_min != null && a.experience_min !== b.experience_min) return false;
  const overlap = textOverlap(a.description_text, b.description_text);
  if (overlap !== null && overlap >= SAME_TEXT) return true;
  // Little text to go by: the same title at the same company, both shown.
  const sameHeader = ca.length > 0 && cb.length > 0 && ta.length > 0 && ta.join(' ') === tb.join(' ');
  return sameHeader && (overlap === null || overlap >= SIMILAR_TEXT);
}

/**
 * One job from two readings of it. The reading that shows more of the posting decides what the job
 * asks for, and the other fills its gaps, so the result (and the Job Fit score) is the same
 * whichever came first. Two readings that show as much keep the first: reading a post again changes
 * nothing unless the post did. Facts a repost changes (pay, link, last date) follow the new reading.
 */
export function mergeReadings(now: NormalizedJob, before: NormalizedJob): NormalizedJob {
  const [n, b] = [words(now.description_text).length, words(before.description_text).length];
  const overlap = textOverlap(now.description_text, before.description_text);
  const rewritten = overlap !== null && overlap < SIMILAR_TEXT;
  const nowIsFuller = n > b * FULLER || (rewritten && b <= n * FULLER);
  const [main, other] = nowIsFuller ? [now, before] : [before, now];
  const has = (j: NormalizedJob, ...keys: (keyof NormalizedJob)[]) => (keys.some((k) => j[k] != null) ? j : null);

  // Groups that only make sense together (a range, a salary with its currency) are taken whole.
  const skills = main.required_skills.length + main.preferred_skills.length > 0 ? main : other;
  const experience = has(main, 'experience_min', 'experience_max') ?? other;
  const salary = has(now, 'salary_min', 'salary_max') ?? before;
  return {
    title: main.title === UNTITLED_ROLE ? other.title : main.title,
    company_name: main.company_name ?? other.company_name,
    location: main.location ?? other.location,
    work_mode: main.work_mode !== 'unknown' ? main.work_mode : other.work_mode,
    employment_type: main.employment_type && main.employment_type !== 'unknown' ? main.employment_type : other.employment_type,
    required_skills: skills.required_skills,
    preferred_skills: skills.preferred_skills,
    experience_min: experience.experience_min,
    experience_max: experience.experience_max,
    education: main.education ?? other.education,
    salary_min: salary.salary_min,
    salary_max: salary.salary_max,
    salary_currency: salary.salary_currency,
    salary_period: salary.salary_period,
    description_text: main.description_text ?? other.description_text,
    apply_url: now.apply_url ?? before.apply_url,
    deadline: now.deadline ?? before.deadline,
  };
}
