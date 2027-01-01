// Job Fit % (formula in job.ts). Pure: runs in the Edge Function and in app tests.
//
//   Job Fit = 100 × Σ weight·component − knockout penalties, then capped for outright rejections
//
// over seven components (must-have skills, nice-to-have skills, relevant experience, role fit,
// education, keywords and industry, location), each 0..1, with weights by the job's level
// (JOB_FIT_PROFILES). Formula 3 reads the résumé the way HR matching engines do: where each
// skill is shown and how recently (fit-evidence.ts), related skills, years in relevant roles,
// title and seniority, leadership, field of study. docs/scoring.md explains each part.
//
// Like a recruiter, it never counts a requirement the post doesn't show as met (formula 2):
// no skills list → the skills the title and description name; no years → the title's seniority
// ("Lead" ≈ 6+ years); nothing to go on → half credit and a note that the score is a rough guess.
import {
  JOB_FIT_FORMULA_VERSION,
  JOB_FIT_PROFILES,
  type CandidateFitInput,
  type JobFitBand,
  type JobFitComponent,
  type JobFitKnockout,
  type JobFitResult,
  type JobFitSkill,
  type JobSummary,
} from './job.ts';
import {
  candidateLevel,
  domainsIn,
  EVIDENCE_CREDIT,
  evidenceIndex,
  FIELD_OTHER_CREDIT,
  fieldNames,
  fieldScore,
  fieldsInJob,
  leadershipEvidence,
  levelFromTitle,
  levelFromYears,
  levelScore,
  needsLeadership,
  relevantYears,
  skillEvidence,
  titleSimilarity,
  type CandidateProfile,
  type Level,
} from './fit-evidence.ts';
import { extractJdKeywords } from './jd-keywords.ts';
import { jobPart } from './job-text.ts';
import { canonicalSkillKey, createSkillMatcher, normalizeWords, scanCatalog, skillKind, uniqueSkills } from './skill-match.ts';

export { extractJdKeywords, JD_KEYWORD_LIMIT } from './jd-keywords.ts';

export type JobFitJob = Pick<
  JobSummary,
  'required_skills' | 'preferred_skills' | 'experience_min' | 'experience_max' | 'education' | 'location' | 'work_mode' | 'description_text'
> & {
  /** Read for seniority ("Lead", "Senior") and skills when the post lists none. */
  title?: string | null;
};

// ---------------------------------------------------------------------------
// Constants (each one is explained in docs/scoring.md)
// ---------------------------------------------------------------------------

/**
 * Experience below the minimum: Ex = ((years + 1) / (min + 1)) ^ EXPERIENCE_CURVE.
 * The +1 keeps freshers from scoring a flat 0 against "1+ years" posts, which in
 * India are routinely open to strong freshers. 1.5 gives 1 yr vs a 3-yr minimum
 * ≈ 0.35, a fresher vs 2 yrs ≈ 0.19, and 6 yrs vs 8 ≈ 0.69 (close misses barely hurt).
 */
export const EXPERIENCE_CURVE = 1.5;
/** Years above the stated maximum before any reduction. Recruiters rarely mind a little extra. */
export const OVER_MAX_GRACE_YEARS = 1;
/** Reduction per year beyond max + grace, floored at OVER_MAX_FLOOR. */
export const OVER_MAX_STEP = 0.1;
export const OVER_MAX_FLOOR = 0.4;

/**
 * Education: one level below the job's minimum still gets half credit (a diploma
 * holder for a "graduate" job is often considered); two or more levels below
 * gets 0.2. When either side is unknown we use 0.85: most entry-level Indian
 * posts accept "any graduate", so not knowing is mildly reassuring, but it
 * should not beat a confirmed match.
 */
export const EDUCATION_ONE_BELOW = 0.5;
export const EDUCATION_FAR_BELOW = 0.2;
export const EDUCATION_UNKNOWN = 0.85;

/**
 * Keywords: coverage is matched ÷ extracted JD keywords, and full credit is
 * given at 80% coverage, since even a perfectly tailored résumé rarely repeats
 * every phrase of a job post (Jobscan suggests aiming for about 75–80%).
 * Without a description we use 0.7: we cannot check, so neither reward nor punish much.
 */
export const KEYWORD_FULL_COVERAGE = 0.8;
export const KEYWORD_UNKNOWN = 0.7;

/** Location: see locationScore below for the rules. */
export const LOCATION_UNKNOWN = 0.8;
export const LOCATION_NO_RELOCATE = 0.3;
/** Different city and we don't know whether the candidate would move. */
export const LOCATION_RELOCATE_UNKNOWN = 0.6;
/** Remote-only candidate vs an onsite job (cap); hybrid is a smaller compromise. */
export const LOCATION_REMOTE_PREF_ONSITE = 0.5;
export const LOCATION_REMOTE_PREF_HYBRID = 0.8;

/**
 * Knockouts are things a recruiter or ATS filter would reject on outright. They
 * subtract points on top of the weighted sum, kept moderate (5–15) so one gap
 * flags the risk without hiding everything else that fits.
 */
export const KNOCKOUT_PENALTIES = {
  /** Fewer than 40% of the must-have skills: the most common reason for ATS rejection. */
  missing_core_skills: 12,
  /**
   * Under half the minimum years, with a minimum of 2+ years (so freshers vs "0–1 yrs" are never hit).
   * The base; the full penalty grows with the gap (see experienceGapPenalty), up to 25.
   */
  experience_gap: 10,
  /** Below the stated minimum qualification (e.g. 12th pass for a "B.Tech" job). */
  education_below_minimum: 8,
  /** Onsite job in another city and the candidate said they won't relocate. */
  location_mismatch: 8,
  /** A note, not a penalty: the post didn't show what it needs. */
  requirements_unclear: 0,
  /** A professional qualification the post requires (CA, CFA, PMP…) and the résumé doesn't show. */
  missing_credential: 12,
  /** A lead, manager or head role and the résumé shows no leading of people. */
  leadership_gap: 10,
  /** A field of study asked for (CS/IT, commerce…) and the degree is in an unrelated one. */
  field_mismatch: 4,
  /** Far more experience than a junior post's maximum: recruiters often pass, expecting a short stay. */
  overqualified: 6,
} as const satisfies Record<JobFitKnockout['id'], number>;
export const CORE_SKILLS_MIN_SHARE = 0.4;
/** At this share or less the penalty is full; in between it grows with the gap, so one skill more or less never moves the score by 12. */
export const CORE_SKILLS_FULL_SHARE = 0.1;

/** Points off for having too few of the must-haves. */
export function coreSkillsPenalty(share: number): number {
  const gap = (CORE_SKILLS_MIN_SHARE - share) / (CORE_SKILLS_MIN_SHARE - CORE_SKILLS_FULL_SHARE);
  return Math.round(KNOCKOUT_PENALTIES.missing_core_skills * Math.min(1, Math.max(0, gap)));
}
/** Extra experience-gap points for having none of the minimum, scaled by how much is missing. */
export const EXPERIENCE_GAP_SCALE = 15;
/**
 * Score caps for what recruiters reject on outright, however well the rest fits:
 * - under a third of a 5+ year minimum (3 years for "Head of Data, 12+ years");
 * - a required qualification missing (no CA for "CA required");
 * - far more experience than a junior post's maximum (16 years for a trainee post).
 */
export const SEVERE_GAP_SHARE = 1 / 3;
export const SEVERE_GAP_MIN_YEARS = 5;
export const SEVERE_GAP_CAP = 20;
export const MISSING_CREDENTIAL_CAP = 40;
export const OVERQUALIFIED_CAP = 55;

/** Senior posts (5+ years): falling short by more than a quarter of the minimum is already a gap. */
export const SENIOR_GAP_SHARE = 0.75;
export const SENIOR_GAP_MIN_YEARS = 5;

/** Whether a recruiter would flag the experience as too little for this minimum. */
export function hasExperienceGap(years: number, min: number): boolean {
  if (min < EXPERIENCE_GAP_MIN_YEARS) return false;
  const share = min >= SENIOR_GAP_MIN_YEARS ? SENIOR_GAP_SHARE : EXPERIENCE_GAP_SHARE;
  return years < share * min;
}

/** 10 points plus up to 15 more, in proportion to the share of the minimum that's missing. */
export function experienceGapPenalty(years: number, min: number): number {
  const missing = Math.min(1, Math.max(0, 1 - Math.max(0, years) / min));
  return Math.round(KNOCKOUT_PENALTIES.experience_gap + EXPERIENCE_GAP_SCALE * missing);
}
/** Years beyond the stated (or, for an entry-level title, implied) maximum that count as overqualified. */
export const OVERQUALIFIED_YEARS = 5;
/** An entry-level title ("Trainee", "Junior") with no stated maximum is for about this many years at most. */
export const ENTRY_LEVEL_MAX_YEARS = 2;

/**
 * Professional qualifications that are screened as such, not as an education level: a B.Com
 * without CA does not meet "CA required". Acronyms match only in capitals; "CA Inter" or
 * "CA Foundation" is a stage on the way, not the qualification.
 */
const CREDENTIALS: { name: string; patterns: RegExp[] }[] = [
  { name: 'CA (Chartered Accountant)', patterns: [/\bCA\b(?![ -]?(Inter|Intermediate|Foundation|Final|aspirant|student))/, /\bchartered accountant\b/i] },
  { name: 'CMA', patterns: [/\b(CMA|ICWA|ICWAI)\b/, /\bcost (and|&) management accountant\b/i, /\bcost accountant\b/i] },
  { name: 'CS (Company Secretary)', patterns: [/\bACS\b/, /\bcompany secretary\b/i] },
  { name: 'CFA', patterns: [/\bCFA\b(?![ -]?(Level|L)\s?[12]\b)/, /\bchartered financial analyst\b/i] },
  { name: 'ACCA', patterns: [/\bACCA\b/] },
  { name: 'CPA', patterns: [/\bCPA\b/, /\bcertified public accountant\b/i] },
  { name: 'FRM', patterns: [/\bFRM\b/] },
  { name: 'PMP', patterns: [/\bPMP\b/, /\bproject management professional\b/i] },
  { name: 'CFP', patterns: [/\bCFP\b/, /\bcertified financial planner\b/i] },
];

/** Words that make a qualification a plus rather than a requirement. */
const PREFERRED_TEXT = /\b(prefer\w*|good to have|nice to have|plus|advantage\w*|desirable|bonus)\b/i;

/**
 * The professional qualifications a job's education text requires (any one of them is enough).
 * "PMP preferred" or "CA is a plus" requires nothing.
 */
export function requiredCredentials(education: string | null | undefined): typeof CREDENTIALS {
  if (!education || PREFERRED_TEXT.test(education)) return [];
  return CREDENTIALS.filter((c) => c.patterns.some((p) => p.test(education)));
}
export const EXPERIENCE_GAP_SHARE = 0.5;
export const EXPERIENCE_GAP_MIN_YEARS = 2;

/**
 * Missing requirements (formula 2). A post that lists no skills is read for the skills its title
 * and description name, at most SKILLS_FROM_TEXT_LIMIT of them. With nothing to read at all, both
 * skill parts get SKILLS_UNKNOWN: an unknown is a coin toss, never a match.
 */
export const SKILLS_FROM_TEXT_LIMIT = 10;
export const SKILLS_UNKNOWN = 0.5;
/** No years stated and no seniority in the title: most such posts are entry-level, but not all. */
export const EXPERIENCE_UNKNOWN = 0.85;

/**
 * Typical minimum years for a title's seniority in Indian job posts, used only when the post states
 * no years. Entry-level words come first and win ("Junior Lead" is junior); then the most senior.
 * "Lead generation" is a sales task, not seniority.
 */
const SENIORITY: [RegExp, number, string][] = [
  [/\b(intern|internship|trainee|apprentice|fresher|freshers|entry[ -]level|junior|jr)\b/i, 0, 'an entry-level'],
  [/\b(head|director|vice president|vp|chief|cto|cio|cfo)\b/i, 10, 'a head or director'],
  [/\b(principal|staff|architect|distinguished)\b/i, 8, 'a principal or architect'],
  [/\b(lead)\b(?! ?gen)/i, 6, 'a lead'],
  [/\b(senior|sr)\b/i, 3, 'a senior'],
  [/\b(manager)\b/i, 3, 'a manager'],
];

/** The title's implied minimum years, or null when it says nothing about seniority. */
export function seniorityFromTitle(title: string | null | undefined): { years: number; label: string } | null {
  if (!title) return null;
  for (const [re, years, label] of SENIORITY) if (re.test(title)) return { years, label };
  return null;
}

/** Skills from the catalog that a text names, most mentioned first (no role words such as "Lead"). */
function skillsNamedIn(text: string): string[] {
  const hits = scanCatalog(normalizeWords(text)).hits.filter((h) => h.kind !== 'S');
  hits.sort((x, y) => y.count - x.count || x.first - y.first);
  return uniqueSkills(hits.map((h) => h.name)).slice(0, SKILLS_FROM_TEXT_LIMIT);
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

// ---------------------------------------------------------------------------
// Experience
// ---------------------------------------------------------------------------

export function experienceScore(years: number, min: number | null, max: number | null): number {
  const y = Math.max(0, Number.isFinite(years) ? years : 0);
  if (min !== null && Number.isFinite(min) && min > 0 && y < min) {
    return clamp01(((y + 1) / (min + 1)) ** EXPERIENCE_CURVE);
  }
  if (max !== null && Number.isFinite(max) && y > max + OVER_MAX_GRACE_YEARS) {
    return Math.max(OVER_MAX_FLOOR, 1 - OVER_MAX_STEP * (y - max - OVER_MAX_GRACE_YEARS));
  }
  return 1;
}

// ---------------------------------------------------------------------------
// Education (onboarding scale: 1 school, 2 diploma, 3 bachelor's, 4 master's, 5 doctorate)
// ---------------------------------------------------------------------------

const EDUCATION_PATTERNS: [number, RegExp][] = [
  [5, /\b(phd|ph d|doctorate|doctoral)\b/],
  [4, /\b(mba|pgdm|pgdba|mtech|me|mca|msc|mcom|ma|ms|mphil|llm|master|masters|post ?graduat\w*|pg)\b/],
  [3, /\b(btech|be|bca|bba|bbm|bcom|bsc|ba|bms|bpharm|bdes|barch|llb|mbbs|bachelor\w*|graduat\w*|graduation|undergraduat\w*|ug|degree|ca|cma)\b/],
  [2, /\b(diploma|iti|polytechnic)\b/],
  [1, /\b(10th|12th|10 ?\+ ?2|class (x|xii|10|12)|std (x|xii|10|12)|ssc|hsc|sslc|puc|higher secondary|senior secondary|intermediate|matric\w*)\b/],
];

/**
 * Lowest qualification the job text accepts, on the 1..5 scale, or null when
 * the text names none. Several options ("B.Tech / Diploma") mean the lowest one
 * counts. "Post graduate" is not read as "graduate". Dots and spaces inside
 * abbreviations are removed first, so "B. Tech", "B.E." and "M.C.A" all parse.
 */
export function parseEducationLevel(text: string | null | undefined): number | null {
  if (!text) return null;
  let s = ` ${text.toLowerCase()} `
    .replace(/\b([a-z])\.\s?(?=[a-z])/g, '$1') // b. tech → btech, m.c.a → mc.a → mca
    .replace(/\./g, ' ')
    .replace(/[^a-z0-9+ ]+/g, ' ')
    .replace(/\s+/g, ' ');
  // Bare "BE"/"ME"/"MA"/"MS"/"BA"/"CA" are also English words: only trust them in the original casing.
  const upper = ` ${text.replace(/\./g, '').replace(/[^A-Za-z0-9]+/g, ' ')} `;
  for (const word of ['be', 'me', 'ma', 'ms', 'ba', 'ca']) {
    if (!new RegExp(` ${word.toUpperCase()} `).test(upper)) s = s.replace(new RegExp(`\\b${word}\\b`, 'g'), ' ');
  }
  let found: number | null = null;
  for (const [level, re] of EDUCATION_PATTERNS) {
    if (re.test(s)) found = found === null ? level : Math.min(found, level);
    // So "post graduate" does not also count as "graduate" (level 3).
    if (level === 4) s = s.replace(/\bpost ?graduat\w*/g, ' ');
  }
  return found;
}

export function educationScore(required: number | null, candidate: number | null): number {
  if (required === null || candidate === null) return EDUCATION_UNKNOWN;
  if (candidate >= required) return 1;
  return required - candidate === 1 ? EDUCATION_ONE_BELOW : EDUCATION_FAR_BELOW;
}

// ---------------------------------------------------------------------------
// Location
// ---------------------------------------------------------------------------

/** Spellings and metro areas that count as the same place for commuting. */
const CITY_GROUPS: string[][] = [
  ['bengaluru', 'bangalore', 'blr'],
  ['mumbai', 'bombay', 'navi mumbai', 'thane', 'mumbai suburban'],
  ['delhi', 'new delhi', 'delhi ncr', 'ncr', 'gurugram', 'gurgaon', 'noida', 'greater noida', 'ghaziabad', 'faridabad'],
  ['chennai', 'madras'],
  ['kolkata', 'calcutta'],
  ['pune', 'poona', 'pimpri chinchwad', 'pimpri', 'chinchwad', 'hinjewadi'],
  ['hyderabad', 'secunderabad', 'cyberabad'],
  ['thiruvananthapuram', 'trivandrum'],
  ['kochi', 'cochin', 'ernakulam'],
  ['mysuru', 'mysore'],
  ['visakhapatnam', 'vizag'],
  ['vadodara', 'baroda'],
  ['puducherry', 'pondicherry'],
  ['mangaluru', 'mangalore'],
  ['ahmedabad', 'amdavad', 'gandhinagar'],
  ['chandigarh', 'mohali', 'sas nagar', 'panchkula'],
  ['bhubaneswar', 'cuttack'],
  ['prayagraj', 'allahabad'],
  // Renamed cities whose old names job boards still write (the city list onboarding suggests uses both).
  ['coimbatore', 'kovai'],
  ['nashik', 'nasik'],
  ['tiruchirappalli', 'trichy', 'tiruchi'],
  ['hubballi', 'hubli'],
  ['belagavi', 'belgaum'],
  ['varanasi', 'banaras', 'benares'],
  ['aurangabad', 'chhatrapati sambhajinagar'],
  ['kozhikode', 'calicut'],
  ['thrissur', 'trichur'],
  ['shivamogga', 'shimoga'],
  ['kalaburagi', 'gulbarga'],
  ['kollam', 'quilon'],
  ['kannur', 'cannanore'],
  ['palakkad', 'palghat'],
  ['rajahmundry', 'rajamahendravaram'],
  ['ballari', 'bellary'],
  ['tumakuru', 'tumkur'],
];
const CITY_ID = new Map<string, number>();
CITY_GROUPS.forEach((g, i) => g.forEach((name) => CITY_ID.has(name) || CITY_ID.set(name, i)));

const normPlace = (s: string) =>
  ` ${s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim()} `;

/** Place ids named in a location string: metro group ids, or the first part as a fallback. */
function placeIds(location: string): Set<string> {
  const s = normPlace(location);
  const ids = new Set<string>();
  for (const [name, id] of CITY_ID) if (s.includes(` ${name} `)) ids.add(`g${id}`);
  if (ids.size === 0) {
    // Unknown city: compare the first part only ("Jaipur, Rajasthan" → "jaipur"), so a
    // shared state name never makes two different cities look the same.
    const first = normPlace(location.split(/[,/|;(]/)[0] ?? '').trim();
    if (first && !/^(india|remote|hybrid|onsite|on site)$/.test(first)) ids.add(first);
  }
  return ids;
}

/** Whether two location texts name the same city or metro; null when either names no place. */
export function samePlace(a: string | null | undefined, b: string | null | undefined): boolean | null {
  const [x, y] = [placeIds(a ?? ''), placeIds(b ?? '')];
  if (x.size === 0 || y.size === 0) return null;
  return [...x].some((id) => y.has(id));
}

const REMOTE_TEXT = /\b(remote|work from home|wfh|anywhere)\b/i;
const ANYWHERE_IN_INDIA = /\b(pan india|anywhere in india|all india)\b/i;

/**
 * Lo rules, in order:
 * - remote job (or a location saying remote / WFH) → 1
 * - job or candidate city unknown → 0.8
 * - same city (or same metro area, or "Pan India") → 1
 * - different city → 1 if open to relocate, 0.3 if not, 0.6 if we don't know
 * - then a remote-only preference caps an onsite job at 0.5 and a hybrid job at 0.8.
 */
export function locationScore(job: Pick<JobFitJob, 'work_mode' | 'location'>, c: CandidateFitInput): { score: number; mismatch: boolean } {
  const loc = (job.location ?? '').trim();
  if (job.work_mode === 'remote' || (job.work_mode === 'unknown' && REMOTE_TEXT.test(loc))) return { score: 1, mismatch: false };
  let score: number;
  let mismatch = false;
  const city = (c.city ?? '').trim();
  if (!loc || !city || /^(india|multiple locations?)$/i.test(loc)) {
    score = LOCATION_UNKNOWN;
  } else if (ANYWHERE_IN_INDIA.test(loc)) {
    score = 1;
  } else {
    const jobIds = placeIds(loc);
    const mine = placeIds(city);
    const same = [...mine].some((id) => jobIds.has(id));
    if (jobIds.size === 0 || mine.size === 0) score = LOCATION_UNKNOWN;
    else if (same) score = 1;
    else if (c.openToRelocate === true) score = 1;
    else if (c.openToRelocate === false) {
      score = LOCATION_NO_RELOCATE;
      mismatch = job.work_mode === 'onsite';
    } else score = LOCATION_RELOCATE_UNKNOWN;
  }
  if (c.remotePreferred === true) {
    if (job.work_mode === 'onsite') score = Math.min(score, LOCATION_REMOTE_PREF_ONSITE);
    if (job.work_mode === 'hybrid') score = Math.min(score, LOCATION_REMOTE_PREF_HYBRID);
  }
  return { score, mismatch };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const EDUCATION_NAMES = ['', 'school (10th/12th)', 'a diploma', 'a bachelor’s degree', 'a master’s degree', 'a doctorate'];

/** Without any job titles or a headline: expected for entry-level posts, a gap for others. */
export const ROLE_NO_TITLES_ENTRY = 0.7;
export const ROLE_NO_TITLES = 0.35;
/** The post has no title to compare with: half, like any unknown. */
export const ROLE_UNKNOWN = 0.5;
/**
 * The résumé headline is a stated target, not a job held. For a fresher with no roles it is the best
 * signal there is; next to roles held in other fields it is an aspiration, worth half.
 */
export const HEADLINE_CREDIT = 0.9;
export const HEADLINE_CREDIT_WITH_ROLES = 0.5;
/** A matching title held more than 2 / 5 years ago counts a little less. */
export const OLD_TITLE_CREDIT = 0.85;
export const OLDER_TITLE_CREDIT = 0.7;
/** Role component, with and without leadership asked for: title, level, leadership. */
export const ROLE_PARTS_LEADING = { title: 0.5, level: 0.2, leadership: 0.3 } as const;
export const ROLE_PARTS = { title: 0.7, level: 0.3 } as const;
/** Only a lead, manager or head title makes missing leadership a knockout ("mentor juniors" alone doesn't). */
const LEADS_ROLE_TITLE = /\b(lead|manager|head|director|vice president|vp|chief|supervisor|team leader)\b(?! ?gen)/i;
/** Importance of a job skill: named in the title, or mentioned twice or more in the description. */
export const SKILL_IN_TITLE_WEIGHT = 2;
export const SKILL_REPEATED_WEIGHT = 1.5;
export const SKILL_SOFT_WEIGHT = 0.5;
/** Industry: share of the keywords part, when the post names an industry. */
export const DOMAIN_SHARE = 0.15;

/** The job's band for weights: entry, mid or senior. */
export function jobBand(min: number | null, max: number | null, titleYears: number | null): JobFitBand {
  if (titleYears === 0 || (max !== null && max <= 2) || (min === 0 && max === null)) return 'entry';
  if ((min !== null && min >= 5) || (titleYears !== null && titleYears >= 5)) return 'senior';
  return 'mid';
}

/** A job's level on the 0..4 scale, from its title or its minimum years. */
function jobLevel(title: string, min: number | null): Level | null {
  const t = levelFromTitle(title);
  if (t !== null) return t;
  return min === null ? null : levelFromYears(min);
}

/**
 * How important each job skill is to this post, for a weighted share. Soft skills and phrases the
 * catalog doesn't know weigh half: filters rarely key on them, résumés word them in many ways, and
 * the same post read twice words them differently.
 */
function skillImportance(skills: string[], title: string, description: string): Map<string, number> {
  const inTitle = new Set(scanCatalog(normalizeWords(title)).hits.map((h) => canonicalSkillKey(h.name)));
  const counts = new Map(scanCatalog(normalizeWords(description)).hits.map((h) => [canonicalSkillKey(h.name), h.count]));
  const out = new Map<string, number>();
  for (const s of skills) {
    const k = canonicalSkillKey(s);
    if (skillKind(s) !== 'T') out.set(s, SKILL_SOFT_WEIGHT);
    else out.set(s, inTitle.has(k) ? SKILL_IN_TITLE_WEIGHT : (counts.get(k) ?? 0) >= 2 ? SKILL_REPEATED_WEIGHT : 1);
  }
  return out;
}

function weightedShare(checks: JobFitSkill[], importance: Map<string, number>): number {
  let total = 0;
  let got = 0;
  for (const c of checks) {
    const w = importance.get(c.name) ?? 1;
    total += w;
    got += w * c.credit;
  }
  return total === 0 ? 0 : got / total;
}

/** Title fit: the best match among roles held (older ones count less) and the headline. */
function titleFit(jobTitle: string, profile: CandidateProfile | undefined, entryLevel: boolean): number | null {
  if (!jobTitle.trim()) return null;
  // Onboarding only, no résumé: no titles to compare.
  if (!profile) return entryLevel ? ROLE_NO_TITLES_ENTRY : ROLE_NO_TITLES;
  let best = 0;
  let any = false;
  for (const r of profile.roles) {
    any = true;
    const ago = profile.nowMonth - r.end;
    const age = ago <= 24 ? 1 : ago <= 60 ? OLD_TITLE_CREDIT : OLDER_TITLE_CREDIT;
    best = Math.max(best, titleSimilarity(r.title, jobTitle) * age);
  }
  if (profile.headline.trim()) {
    any = true;
    const credit = profile.roles.length === 0 ? HEADLINE_CREDIT : HEADLINE_CREDIT_WITH_ROLES;
    best = Math.max(best, titleSimilarity(profile.headline, jobTitle) * credit);
  }
  if (!any) return entryLevel ? ROLE_NO_TITLES_ENTRY : ROLE_NO_TITLES;
  // Nobody applying to an entry-level post is expected to have held its title.
  return entryLevel ? Math.max(best, ROLE_NO_TITLES_ENTRY) : best;
}

export function computeJobFit(job: JobFitJob, candidate: CandidateFitInput): JobFitResult {
  const title = job.title ?? '';
  // Without the company talk and benefits: a pasted page has them, a screenshot often doesn't.
  const description = jobPart(job.description_text);
  const profile = candidate.profile;
  const listed = uniqueSkills(job.required_skills ?? []);
  const listedPreferred = uniqueSkills(job.preferred_skills ?? []);
  // No skills list: the skills the title and description name are what the job needs.
  const fromText =
    listed.length === 0 && listedPreferred.length === 0 ? skillsNamedIn([title, description].filter(Boolean).join('\n')) : [];
  const required = listed.length > 0 ? listed : fromText;
  const requiredKeys = new Set(required.map(canonicalSkillKey));
  // A skill listed as both required and preferred is counted once, as required.
  const preferred = listedPreferred.filter((s) => !requiredKeys.has(canonicalSkillKey(s)));
  const matcher = createSkillMatcher(candidate.skills ?? [], candidate.resumeText ?? '');
  const idx = evidenceIndex(matcher, profile, { verified: candidate.verifiedSkills ?? [], practised: candidate.practisedSkills ?? [] });
  const skillsUnknown = required.length === 0 && preferred.length === 0;

  // ---- The job's level: sets the weights, and how much a project counts as proof.
  const titled = seniorityFromTitle(title);
  const seniority = job.experience_min == null ? titled : null;
  const minYears = job.experience_min ?? (seniority && seniority.years > 0 ? seniority.years : null);
  // A junior title with no stated maximum is still a junior job.
  const maxYears = job.experience_max ?? (titled?.years === 0 ? ENTRY_LEVEL_MAX_YEARS : null);
  const band = jobBand(job.experience_min ?? (titled && titled.years > 0 ? titled.years : null), maxYears, titled?.years ?? null);

  // ---- Skills: evidence, recency, related skills, importance.
  const importance = skillImportance([...required, ...preferred], title, description);
  const reqChecks = required.map((s) => skillEvidence(s, true, idx, matcher, band === 'entry'));
  const prefChecks = preferred.map((s) => skillEvidence(s, false, idx, matcher, band === 'entry'));
  const rqShare = required.length === 0 ? SKILLS_UNKNOWN : weightedShare(reqChecks, importance);
  const pfShare = preferred.length === 0 ? null : weightedShare(prefChecks, importance);
  // Only nice-to-haves listed: they are the skills the post asks for, so both parts use them.
  const rq = skillsUnknown ? SKILLS_UNKNOWN : required.length === 0 ? (pfShare ?? SKILLS_UNKNOWN) : rqShare;
  // No nice-to-haves listed: they add nothing either way, so this part follows the must-haves.
  const pf = pfShare ?? rq;
  const has = (c: JobFitSkill) => c.evidence !== 'missing' && c.evidence !== 'related';

  // ---- Experience: years in relevant roles, against both the minimum and the maximum. A career
  // switcher's 7 years in sales don't make them overqualified for a data trainee post.
  const total = Math.max(0, candidate.yearsExperience);
  // Tools and domains say what kind of work a role was; soft skills fit any role.
  const known = [...required, ...preferred].filter((s) => skillKind(s) === 'T');
  const relevant = idx && idx.roles.length > 0 ? Math.min(total, relevantYears(idx, title, known.length > 0 ? known : [...required, ...preferred])) : total;
  const ex =
    job.experience_min == null && job.experience_max == null && !seniority
      ? EXPERIENCE_UNKNOWN
      : experienceScore(relevant, minYears, maxYears);

  // ---- Role: title similarity, level, and leadership when the job leads people.
  const leading = needsLeadership(title, description);
  const tf = titleFit(title, profile, band === 'entry');
  const lvl = levelScore(candidateLevel(total, profile?.roles ?? []), jobLevel(title, minYears));
  const lead = leading ? leadershipEvidence(profile, profile?.roles ?? []) : null;
  const role =
    tf === null
      ? ROLE_UNKNOWN
      : lead === null
        ? ROLE_PARTS.title * tf + ROLE_PARTS.level * lvl
        : ROLE_PARTS_LEADING.title * tf + ROLE_PARTS_LEADING.level * lvl + ROLE_PARTS_LEADING.leadership * lead;

  // ---- Education: level, field of study, and professional qualifications.
  const requiredEd = parseEducationLevel(job.education);
  // A required qualification (CA, CFA…) is screened on its own: having it meets the education bar,
  // missing it doesn't, whatever the degree.
  const credentials = requiredCredentials(job.education);
  const candidateText = [...(candidate.skills ?? []), candidate.resumeText ?? ''].join('\n');
  const hasCredential = credentials.some((c) => c.patterns.some((p) => p.test(candidateText)));
  const credentialMissing = credentials.length > 0 && !hasCredential;
  const askedFields = fieldsInJob(job.education);
  const field = fieldScore(askedFields, profile?.degrees ?? []);
  const level = credentials.length === 0 ? educationScore(requiredEd, candidate.educationLevel) : hasCredential ? 1 : EDUCATION_FAR_BELOW;
  const ed = field === null ? level : level * field;

  // ---- Keywords and industry.
  const keywords = extractJdKeywords(description);
  const coverage = keywords.length === 0 ? KEYWORD_UNKNOWN : clamp01(keywords.filter((k) => matcher.has(k)).length / keywords.length / KEYWORD_FULL_COVERAGE);
  const jobDomains = domainsIn([title, description].join('\n'));
  const workText = profile ? [...profile.roles.map((r) => r.text), ...profile.projects].join('\n') : candidate.resumeText ?? '';
  const domainMatch = jobDomains.length === 0 ? null : domainsIn(workText).some((d) => jobDomains.includes(d)) ? 1 : 0;
  const kw = domainMatch === null ? coverage : (1 - DOMAIN_SHARE) * coverage + DOMAIN_SHARE * domainMatch;

  const lo = locationScore(job, candidate);

  const components: Record<JobFitComponent, number> = {
    requiredSkills: round4(clamp01(rq)),
    preferredSkills: round4(clamp01(pf)),
    experience: round4(clamp01(ex)),
    role: round4(clamp01(role)),
    education: round4(clamp01(ed)),
    keywords: round4(clamp01(kw)),
    location: round4(clamp01(lo.score)),
  };

  const knockouts: JobFitKnockout[] = [];
  if (skillsUnknown) {
    knockouts.push({
      id: 'requirements_unclear',
      penalty: KNOCKOUT_PENALTIES.requirements_unclear,
      message: 'We couldn’t see the skills this job needs, so this score is a rough guess. Scan the requirements part of the post for an accurate score.',
    });
  } else if (fromText.length > 0) {
    knockouts.push({
      id: 'requirements_unclear',
      penalty: KNOCKOUT_PENALTIES.requirements_unclear,
      message: 'This post doesn’t list its skills, so we checked you against the skills its title and description name.',
    });
  }
  // ATS filters check presence, not depth: a listed skill counts, a related one half.
  const presence = weightedShare(
    reqChecks.map((c) => ({ ...c, credit: has(c) ? 1 : c.evidence === 'related' ? EVIDENCE_CREDIT.related : 0 })),
    importance,
  );
  if (required.length > 0 && presence < CORE_SKILLS_MIN_SHARE) {
    knockouts.push({
      id: 'missing_core_skills',
      penalty: coreSkillsPenalty(presence),
      message: `You have ${reqChecks.filter(has).length} of the ${required.length} must-have skills. Recruiters usually filter on these first.`,
    });
  }
  const caps: number[] = [];
  const min = minYears;
  if (min !== null && hasExperienceGap(relevant, min)) {
    const yours = Math.round(relevant * 10) / 10;
    const all = Math.round(total * 10) / 10;
    const shows = all - yours >= 0.5 ? `about ${yours} years of relevant experience (${all} in all)` : `about ${yours}`;
    if (min >= SEVERE_GAP_MIN_YEARS && relevant < SEVERE_GAP_SHARE * min) caps.push(SEVERE_GAP_CAP);
    knockouts.push({
      id: 'experience_gap',
      penalty: experienceGapPenalty(relevant, min),
      message:
        job.experience_min != null
          ? `This job asks for at least ${min} years of experience; your résumé shows ${shows}.`
          : `This is ${seniority?.label} role, which usually needs about ${min}+ years of experience; your résumé shows ${shows}.`,
    });
  }
  if (maxYears !== null && relevant > maxYears + OVERQUALIFIED_YEARS) {
    caps.push(OVERQUALIFIED_CAP);
    knockouts.push({
      id: 'overqualified',
      penalty: KNOCKOUT_PENALTIES.overqualified,
      message: `This job is for up to ${maxYears} years of experience; with about ${Math.round(relevant)} in this kind of work, recruiters may see you as overqualified.`,
    });
  }
  if (lead !== null && lead < 0.5 && LEADS_ROLE_TITLE.test(title)) {
    knockouts.push({
      id: 'leadership_gap',
      penalty: KNOCKOUT_PENALTIES.leadership_gap,
      message: 'This role leads a team, and your résumé doesn’t show you leading or mentoring people yet. Add it if you have.',
    });
  }
  if (credentialMissing) {
    caps.push(MISSING_CREDENTIAL_CAP);
    knockouts.push({
      id: 'missing_credential',
      penalty: KNOCKOUT_PENALTIES.missing_credential,
      message: `This job asks for ${credentials.map((c) => c.name).join(' or ')}, and your résumé doesn’t show it.`,
    });
  } else if (credentials.length === 0 && requiredEd !== null && candidate.educationLevel !== null && candidate.educationLevel < requiredEd) {
    knockouts.push({
      id: 'education_below_minimum',
      penalty: KNOCKOUT_PENALTIES.education_below_minimum,
      message: `This job asks for ${EDUCATION_NAMES[requiredEd]} or higher.`,
    });
  }
  if (field !== null && field <= FIELD_OTHER_CREDIT) {
    knockouts.push({
      id: 'field_mismatch',
      penalty: KNOCKOUT_PENALTIES.field_mismatch,
      message: `This job asks for a degree in ${fieldNames(askedFields)}, and yours is in a different field.`,
    });
  }
  if (lo.mismatch) {
    knockouts.push({
      id: 'location_mismatch',
      penalty: KNOCKOUT_PENALTIES.location_mismatch,
      message: `This job is onsite in ${job.location}, and you said you’d rather not relocate.`,
    });
  }

  const weights = JOB_FIT_PROFILES[band];
  const weighted = (Object.keys(weights) as JobFitComponent[]).reduce((sum, k) => sum + weights[k] * components[k], 0);
  const penalty = knockouts.reduce((s, k) => s + k.penalty, 0);
  const score = Math.round(Math.min(100, ...caps, Math.max(0, 100 * weighted - penalty)));

  const skills = [...reqChecks, ...prefChecks];
  return {
    score,
    components,
    weights: { ...weights },
    band,
    matchedSkills: skills.filter(has).map((c) => c.name),
    missingRequiredSkills: reqChecks.filter((c) => !has(c)).map((c) => c.name),
    missingPreferredSkills: prefChecks.filter((c) => !has(c)).map((c) => c.name),
    skills,
    relevantYears: Math.round(relevant * 100) / 100,
    knockouts,
    formulaVersion: JOB_FIT_FORMULA_VERSION,
  };
}
