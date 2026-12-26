// The evidence side of Job Fit (formula 3): how a recruiter, or an HR matching engine, reads a
// résumé against a job beyond "is the word there". Pure and deterministic, no AI, so the score is
// explainable, testable and the same every time. docs/scoring.md explains each rule.
//
// What HR matching engines do, and where it lives here:
// - Skill evidence and recency (CV parsers record, per skill, the months used and when it was last
//   used): skillEvidence. A skill shown in recent work counts more than one only listed.
// - Skills tested in the app (formula 6): a skill proven in a sprint's "Prove it" level counts like a
//   certification, and one practised in sprints a little more than one only listed.
// - Related skills (skills taxonomies): RELATED_SKILLS. Tableau for a Power BI job is a close match.
// - Relevant experience, not total years: relevantYears. Years in roles like this one count fully.
// - Job title and seniority (title normalisation): titleSimilarity, candidateLevel, jobLevel.
// - Leadership when the job leads people: needsLeadership, leadershipEvidence.
// - Field of study, not just degree level: fieldsInText, fieldScore.
// - Industry/domain: domainsIn.
//
// Never read (fairness): name, contact details, photo, age or dates of birth, gender, marital
// status, college names, and career gaps. CandidateProfile does not carry them.
import { canonicalSkillKey, createSkillMatcher, normalizeWords, type SkillMatcher } from './skill-match.ts';

/** A dated role from the Experience section. Months are year × 12 + month index (0-based). */
export type CandidateRole = {
  title: string;
  /** Title, company and bullets: where skills are looked for. */
  text: string;
  start: number;
  end: number;
  internship: boolean;
};

export type CandidateDegree = {
  /** Degree and field as written, e.g. "B.Tech Computer Science". */
  text: string;
  level: number | null;
};

/** What the résumé shows, section by section, for evidence-based scoring. */
export type CandidateProfile = {
  /** "Today" as a month index, so recency is measured the same way on the phone and the server. */
  nowMonth: number;
  /** The résumé's target title, e.g. "Data Analyst". */
  headline: string;
  roles: CandidateRole[];
  /** Each project's name, role and bullets. */
  projects: string[];
  /** Each certification's name and issuer. */
  certifications: string[];
  degrees: CandidateDegree[];
  /** Summary and achievements: read for leadership, never as work evidence. */
  otherText: string;
};

// ---------------------------------------------------------------------------
// Skill evidence
// ---------------------------------------------------------------------------

export type SkillEvidence = 'work' | 'verified' | 'project' | 'certification' | 'practised' | 'listed' | 'related' | 'missing';

/**
 * Credit for a job skill by the strongest place the résumé shows it. Work is full credit when used
 * in the last 3 years; a project, a certification or a skill verified in the app (a passed "Prove
 * it" sprint: a quiz of 80 or more and a task, both checked on the server) is near it, the way
 * freshers show skills; a skill only listed is believed, but less, and a little more once practised
 * in sprints; a related skill (Tableau for Power BI) is half.
 */
export const EVIDENCE_CREDIT: Record<SkillEvidence, number> = {
  work: 1,
  verified: 0.9,
  project: 0.9,
  certification: 0.9,
  practised: 0.8,
  listed: 0.75,
  related: 0.5,
  missing: 0,
};

/** How far the person got with their skills in sprints (formula 6). Names as the catalog has them. */
export type SkillProgress = { verified: readonly string[]; practised: readonly string[] };
/** A project or certification as the only evidence, for a mid or senior post. */
export const PROJECT_CREDIT_EXPERIENCED = 0.8;
/** Work evidence by how long ago the skill was last used. */
export const RECENT_MONTHS = 36;
export const STALE_MONTHS = 72;
export const WORK_CREDIT_STALE = 0.9;
export const WORK_CREDIT_OLD = 0.8;
/** However old or brief, work use still beats a bare list (0.75). */
export const WORK_CREDIT_FLOOR = 0.8;
/** Used at work for under a year: a little less than a skill used for longer. */
export const WORK_SHORT_MONTHS = 12;
export const WORK_CREDIT_SHORT = 0.9;

/**
 * Groups of skills a recruiter treats as close substitutes: knowing one, you'd pick up another
 * quickly. Not the same skill (that's the alias table), so it earns half credit, and the job's
 * own skill stays on the list to learn.
 */
export const RELATED_SKILLS: readonly (readonly string[])[] = [
  ['Power BI', 'Tableau', 'Looker', 'Qlik', 'Looker Studio'],
  ['AWS', 'Microsoft Azure', 'Google Cloud Platform'],
  ['PyTorch', 'TensorFlow', 'Keras', 'JAX'],
  ['MySQL', 'PostgreSQL', 'Microsoft SQL Server', 'Oracle Database', 'SQLite'],
  ['MongoDB', 'Cassandra', 'DynamoDB', 'Couchbase', 'Firebase'],
  ['React', 'Angular', 'Vue.js', 'Svelte'],
  ['Django', 'Flask', 'FastAPI'],
  ['Express', 'Node.js'],
  ['Spring Boot', 'ASP.NET'],
  ['Flutter', 'React Native'],
  ['Kotlin', 'Java'],
  ['JavaScript', 'TypeScript'],
  ['C', 'C++'],
  ['C#', 'Java'],
  ['Salesforce', 'Zoho CRM', 'HubSpot'],
  ['Tally ERP', 'QuickBooks', 'Zoho Books', 'Busy'],
  ['Figma', 'Adobe XD', 'Sketch'],
  ['Adobe Photoshop', 'Adobe Illustrator', 'CorelDRAW', 'Canva'],
  ['Jenkins', 'GitHub Actions', 'GitLab CI', 'CircleCI'],
  ['Terraform', 'Ansible'],
  ['Apache Kafka', 'RabbitMQ'],
  ['Apache Spark', 'Hadoop', 'Databricks'],
  ['Snowflake', 'BigQuery', 'Amazon Redshift'],
  ['Selenium', 'Cypress', 'Playwright', 'Appium'],
  ['JIRA', 'Asana', 'Trello'],
  ['Microsoft Excel', 'Google Sheets'],
  ['Google Ads', 'Meta Ads'],
  ['SEMrush', 'Ahrefs', 'SEO'],
  ['LangChain', 'LlamaIndex'],
  ['scikit-learn', 'XGBoost'],
  ['Agile', 'Scrum', 'Kanban'],
  ['Adobe Premiere Pro', 'Final Cut Pro', 'DaVinci Resolve'],
  ['SAS', 'SPSS', 'Stata', 'R'],
  ['AutoCAD', 'SolidWorks', 'CATIA'],
  ['Google Analytics', 'Mixpanel'],
  ['Machine Learning', 'Deep Learning'],
  ['LLMs', 'Generative AI', 'NLP'],
];

/** canonical key → the other members of its groups, as display names. */
const RELATED = new Map<string, Set<string>>();
for (const group of RELATED_SKILLS) {
  for (const a of group) {
    const key = canonicalSkillKey(a);
    const set = RELATED.get(key) ?? new Set<string>();
    for (const b of group) if (b !== a) set.add(b);
    RELATED.set(key, set);
  }
}

/** Skills a recruiter would accept as close to this one. */
export function relatedSkills(skill: string): string[] {
  return [...(RELATED.get(canonicalSkillKey(skill)) ?? [])];
}

export type SkillCheck = {
  /** The job's own wording. */
  name: string;
  required: boolean;
  evidence: SkillEvidence;
  credit: number;
  /** For a related match: the candidate's skill that is close to this one. */
  via?: string;
  /** Months used at work (roles overlapping are counted once). */
  months?: number;
  /** Months since last used at work; 0 means in the current role. */
  lastUsedMonthsAgo?: number;
};

/** Matchers built once per candidate, reused for every job skill. */
export type EvidenceIndex = {
  all: SkillMatcher;
  roles: { role: CandidateRole; m: SkillMatcher }[];
  projects: SkillMatcher;
  certifications: SkillMatcher;
  verified: SkillMatcher;
  practised: SkillMatcher;
  nowMonth: number;
} | null;

export function evidenceIndex(all: SkillMatcher, profile: CandidateProfile | undefined, progress?: SkillProgress): EvidenceIndex {
  if (!profile) return null;
  return {
    all,
    roles: profile.roles.map((role) => ({ role, m: createSkillMatcher([], role.text) })),
    projects: createSkillMatcher([], profile.projects.join('\n')),
    certifications: createSkillMatcher([], profile.certifications.join('\n')),
    verified: createSkillMatcher(progress?.verified ?? [], ''),
    practised: createSkillMatcher(progress?.practised ?? [], ''),
    nowMonth: profile.nowMonth,
  };
}

/** Months covered by inclusive [start, end] ranges, overlaps once. */
export function coveredMonths(ranges: [number, number][]): number {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const r of sorted) {
    if (cur && r[0] <= cur[1] + 1) cur[1] = Math.max(cur[1], r[1]);
    else {
      if (cur) total += cur[1] - cur[0] + 1;
      cur = [r[0], r[1]];
    }
  }
  if (cur) total += cur[1] - cur[0] + 1;
  return total;
}

/**
 * Where and how strongly the résumé shows one job skill. Without a profile (a caller that only has
 * a skills list), a skill the candidate has counts in full, as before formula 3. A skill verified in
 * a sprint is in the candidate's skills (buildCandidate adds it), so it is never missing.
 */
export function skillEvidence(name: string, required: boolean, idx: EvidenceIndex, all: SkillMatcher, entryLevel = true): SkillCheck {
  if (!all.has(name)) {
    for (const r of relatedSkills(name)) {
      if (all.has(r)) return { name, required, evidence: 'related', credit: EVIDENCE_CREDIT.related, via: r };
    }
    return { name, required, evidence: 'missing', credit: 0 };
  }
  if (!idx) return { name, required, evidence: 'listed', credit: 1 };
  const used = idx.roles.filter((r) => r.m.has(name)).map((r) => r.role);
  if (used.length > 0) {
    const months = coveredMonths(used.map((r) => [r.start, r.end]));
    const lastUsedMonthsAgo = Math.max(0, idx.nowMonth - Math.max(...used.map((r) => r.end)));
    const recency = lastUsedMonthsAgo <= RECENT_MONTHS ? 1 : lastUsedMonthsAgo <= STALE_MONTHS ? WORK_CREDIT_STALE : WORK_CREDIT_OLD;
    const depth = months < WORK_SHORT_MONTHS ? WORK_CREDIT_SHORT : 1;
    const credit = Math.max(WORK_CREDIT_FLOOR, recency * depth);
    return { name, required, evidence: 'work', credit: Math.min(1, credit), months, lastUsedMonthsAgo };
  }
  // For a post that wants experience, a skill shown only in a project, a course or a test is less proof.
  const side = entryLevel ? 1 : PROJECT_CREDIT_EXPERIENCED / EVIDENCE_CREDIT.project;
  if (idx.verified.has(name)) return { name, required, evidence: 'verified', credit: EVIDENCE_CREDIT.verified * side };
  if (idx.projects.has(name)) return { name, required, evidence: 'project', credit: EVIDENCE_CREDIT.project * side };
  if (idx.certifications.has(name)) return { name, required, evidence: 'certification', credit: EVIDENCE_CREDIT.certification * side };
  if (idx.practised.has(name)) return { name, required, evidence: 'practised', credit: EVIDENCE_CREDIT.practised };
  return { name, required, evidence: 'listed', credit: EVIDENCE_CREDIT.listed };
}

// ---------------------------------------------------------------------------
// Job titles
// ---------------------------------------------------------------------------

/** Level and filler words: "Senior Data Engineer" and "Data Engineer II" are the same job family. */
const TITLE_DROP = new Set(
  ('senior sr junior jr lead principal staff head chief associate assistant trainee intern internship apprentice ' +
    'graduate fresher entry level i ii iii iv v 1 2 3 of and the a an for in to with at executive officer specialist ' +
    'coordinator consultant member team professional expert young').split(' '),
);
/** Spellings of one role word (after normalizeWords, which drops plurals: "analytics" → "analytic"). */
const TITLE_SAME: [RegExp, string][] = [
  [/\b(developer|programmer|engineer|sde|swe|dev)\b/g, 'engineer'],
  [/\b(machine learning|ml)\b/g, 'ml'],
  [/\b(artificial intelligence|genai|generative ai|ai)\b/g, 'ai'],
  [/\b(data scien\w*)\b/g, 'datascience'],
  [/\b(business intelligence|bi)\b/g, 'bi'],
  [/\b(human resource|hr|people operation)\b/g, 'hr'],
  [/\b(quality assurance|qa|tester|testing|test)\b/g, 'qa'],
  [/\b(front ?end|frontend)\b/g, 'frontend'],
  [/\b(back ?end|backend)\b/g, 'backend'],
  [/\b(full ?stack|fullstack)\b/g, 'fullstack'],
  [/\b(analytic|analysis|analyst)\b/g, 'analyst'],
  [/\b(accountant|account|accounting)\b/g, 'accounts'],
  [/\b(marketer|marketing)\b/g, 'marketing'],
  [/\b(designer|design)\b/g, 'design'],
  [/\b(manager|management)\b/g, 'manager'],
  [/\b(sale|selling|salesperson|lead generation|telesale|telecaller|tele caller|inside sale)\b/g, 'sales'],
  [/\b(recruiter|recruitment|talent acquisition)\b/g, 'recruiter'],
  [/\b(writer|writing|copywriter)\b/g, 'writer'],
];
/** Role words close enough to count as most of a match. */
const TITLE_NEAR: string[][] = [
  ['ai', 'ml', 'datascience', 'nlp', 'deep'],
  ['frontend', 'backend', 'fullstack', 'software', 'web', 'application'],
  ['analyst', 'bi', 'datascience'],
  ['sales', 'business development', 'bd', 'account'],
  ['accounts', 'finance', 'audit', 'tax'],
  ['marketing', 'digital', 'growth', 'brand', 'seo', 'content'],
  ['design', 'ui', 'ux', 'product design'],
  ['hr', 'recruiter'],
  ['support', 'service', 'customer', 'helpdesk'],
];
const NEAR = new Map<string, number>();
TITLE_NEAR.forEach((g, i) => g.forEach((w) => NEAR.set(w, i)));
export const TITLE_NEAR_CREDIT = 0.6;

function roleWordsOf(text: string): Set<string> {
  let s = ` ${normalizeWords(text).join(' ')} `;
  for (const [re, to] of TITLE_SAME) s = s.replace(re, to);
  return new Set(s.split(' ').filter((w) => w && !TITLE_DROP.has(w)));
}

/** "Senior Manager-National-Tech Consulting": the role ends at the dash, with or without spaces. */
const TITLE_JOINED = /\b(manager|engineer|developer|analyst|consultant|lead|executive|associate|architect|specialist|director|officer|scientist|designer|intern|trainee)\s*[-–—]\s*/gi;

/** A title's role words: "Lead AI Engineer – Generative AI & Data Platforms" → ai, engineer. */
export function titleWords(title: string): Set<string> {
  // The part after a dash, bar or bracket is usually decoration ("– Generative AI & Data Platforms"),
  // unless the first part is only a level ("Graduate Trainee - Analytics").
  const spaced = title.replace(TITLE_JOINED, '$1 - ');
  const core = roleWordsOf(spaced.split(/\s[–—-]\s|\||\(|,/)[0] ?? title);
  return core.size > 0 ? core : roleWordsOf(title);
}

/** 0..1: how alike two job titles are (weighted Jaccard over role words; near words count 0.6). */
export function titleSimilarity(a: string, b: string): number {
  const A = titleWords(a);
  const B = titleWords(b);
  if (A.size === 0 || B.size === 0) return 0;
  let overlap = 0;
  const usedB = new Set<string>();
  for (const w of A) {
    if (B.has(w)) {
      overlap += 1;
      usedB.add(w);
      continue;
    }
    const g = NEAR.get(w);
    const near = g === undefined ? undefined : [...B].find((x) => !usedB.has(x) && NEAR.get(x) === g);
    if (near) {
      overlap += TITLE_NEAR_CREDIT;
      usedB.add(near);
    }
  }
  const union = A.size + B.size - overlap;
  return union <= 0 ? 0 : Math.min(1, overlap / union);
}

// ---------------------------------------------------------------------------
// Relevant experience
// ---------------------------------------------------------------------------

/** Every month of work counts at least this much: general experience still has value (7 unrelated years ≈ 1.4). */
export const UNRELATED_ROLE_WEIGHT = 0.2;
/** A role this relevant counts in full. */
export const RELEVANT_ROLE_AT = 0.6;
/** Internships and traineeships count at half (see resume-text.ts). */
export const INTERNSHIP_ROLE_WEIGHT = 0.5;

/**
 * How relevant a role is to a job: the better of its title's similarity and how many of the job's
 * skills its bullets show (4 of them is plenty, capped at 0.9 so the title still matters). One
 * skill in passing ("kept the sales tracker in Excel") doesn't make a role relevant: it takes two.
 */
export function roleRelevance(role: CandidateRole, jobTitle: string, jobSkills: string[], m: SkillMatcher): number {
  const title = jobTitle ? titleSimilarity(role.title, jobTitle) : 0;
  const total = Math.min(4, jobSkills.length);
  const found = jobSkills.filter((s) => m.has(s)).length;
  // A post that names only one or two skills can't ask for two of them in one role.
  const used = total === 0 || (found < 2 && total > 2) ? 0 : total === 1 ? found * 0.45 : Math.min(1, found / total) * 0.9;
  return Math.max(title, used);
}

/** A role's weight in relevant years: 0.25 for unrelated work, rising to 1 at relevance 0.6. */
export function roleWeight(relevance: number, internship: boolean): number {
  const w = UNRELATED_ROLE_WEIGHT + (1 - UNRELATED_ROLE_WEIGHT) * Math.min(1, relevance / RELEVANT_ROLE_AT);
  return internship ? w * INTERNSHIP_ROLE_WEIGHT : w;
}

/** Relevant years: each month counted once, at the weight of the most relevant role that month. */
export function relevantYears(idx: NonNullable<EvidenceIndex>, jobTitle: string, jobSkills: string[]): number {
  const byMonth = new Map<number, number>();
  for (const { role, m } of idx.roles) {
    const w = roleWeight(roleRelevance(role, jobTitle, jobSkills, m), role.internship);
    for (let mo = role.start; mo <= role.end; mo++) byMonth.set(mo, Math.max(byMonth.get(mo) ?? 0, w));
  }
  let months = 0;
  for (const w of byMonth.values()) months += w;
  return Math.round((months / 12) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Seniority and leadership
// ---------------------------------------------------------------------------

/** 0 entry, 1 mid, 2 senior, 3 lead or principal, 4 head or director. */
export type Level = 0 | 1 | 2 | 3 | 4;

export function levelFromYears(years: number): Level {
  if (years < 1) return 0;
  if (years < 5) return 1;
  if (years < 8) return 2;
  if (years < 12) return 3;
  return 4;
}

const TITLE_LEVEL: [RegExp, Level][] = [
  [/\b(intern|internship|trainee|apprentice|fresher|junior|jr|graduate)\b/i, 0],
  [/\b(head|director|vice president|vp|chief|cto|cio|cfo|ceo|coo)\b/i, 4],
  [/\b(principal|staff|architect|distinguished|lead)\b(?! ?gen)/i, 3],
  [/\b(senior|sr|manager)\b/i, 2],
];

/** The level a title states, or null. */
export function levelFromTitle(title: string): Level | null {
  for (const [re, level] of TITLE_LEVEL) if (re.test(title)) return level;
  return null;
}

/** The candidate's level: from total years, raised by a senior title held for a year or more. */
export function candidateLevel(totalYears: number, roles: CandidateRole[]): Level {
  let level = levelFromYears(totalYears);
  for (const r of roles) {
    const t = levelFromTitle(r.title);
    if (t !== null && t > level && r.end - r.start + 1 >= 12) level = t;
  }
  return level;
}

/** 1 at the job's level, less the further away; a little above is better than a little below. */
export function levelScore(candidate: Level, job: Level | null): number {
  if (job === null) return 0.85;
  const d = candidate - job;
  if (d === 0) return 1;
  if (d === 1) return 0.8;
  if (d === -1) return 0.7;
  if (Math.abs(d) === 2) return 0.4;
  return 0.15;
}

const LEADS_TITLE = /\b(lead|manager|head|director|vice president|vp|chief|supervisor|team leader)\b(?! ?gen)/i;
const LEADS_TEXT =
  /\b(lead|leading|manage|managing|mentor|mentoring|supervise|supervising|head|build)\s+(a |an |the |our )?(small |large |growing |cross-functional )?(team|teams|squad|group of|engineers|analysts|developers|staff|direct reports)\b|\b(people management|team management|team handling|direct reports)\b/i;
const LED_TEXT =
  /\b(led|managed|mentored|supervised|headed|coached|hired)\b[^.;\n]{0,25}\b(team|teams|engineers|analysts|developers|interns|reports|associates|staff|people)\b|\bteam of \d+\b|\bteam lead\b/i;

/** Whether the job leads people: a lead/manager/head title, or a description that says so. */
export function needsLeadership(title: string, description: string): boolean {
  return LEADS_TITLE.test(title) || LEADS_TEXT.test(description);
}

/** 1: led people in a role; 0.6: only in projects, the summary or achievements; 0.2: not shown. */
export function leadershipEvidence(profile: CandidateProfile | undefined, roles: CandidateRole[]): number | null {
  if (!profile) return null;
  if (roles.some((r) => (LEADS_TITLE.test(r.title) && r.end - r.start + 1 >= 6) || LED_TEXT.test(r.text))) return 1;
  if (LED_TEXT.test([...profile.projects, profile.otherText].join('\n'))) return 0.6;
  return 0.2;
}

// ---------------------------------------------------------------------------
// Field of study
// ---------------------------------------------------------------------------

type Field = 'computing' | 'engineering' | 'math' | 'science' | 'commerce' | 'business' | 'design' | 'arts' | 'law' | 'health';

/** Explicit field words (for both sides) and degree names that imply a field (candidate side only). */
const FIELD_WORDS: [Field, RegExp][] = [
  ['computing', /\b(computer|computing|software|information technology|it|cse|cs|data science|artificial intelligence|ai|machine learning|informatics|cyber ?security)\b/],
  ['engineering', /\b(engineering|mechanical|civil|electrical|electronics|ece|eee|chemical|instrumentation|mechatronics)\b/],
  ['math', /\b(mathematics|maths?|statistics|actuarial|econometrics|quantitative)\b/],
  ['science', /\b(physics|chemistry|biology|biotechnology|life sciences?|microbiology|zoology|botany)\b/],
  ['commerce', /\b(commerce|accounting|accountancy|finance|banking|taxation|economics)\b/],
  ['business', /\b(business|management|marketing|human resources?|hr|operations|supply chain|international business)\b/],
  ['design', /\b(design|fine arts|animation|architecture|multimedia|fashion)\b/],
  ['arts', /\b(arts|humanities|english|journalism|mass communication|media|literature|psychology|sociology|political science|history)\b/],
  ['law', /\b(law|legal)\b/],
  ['health', /\b(medicine|nursing|pharmacy|physiotherapy|dental|healthcare)\b/],
];
const DEGREE_FIELD: [Field, RegExp][] = [
  ['computing', /\b(bca|mca)\b/],
  ['engineering', /\b(btech|be|mtech|me)\b/],
  ['commerce', /\b(bcom|mcom|ca|cma|acca|cpa|cfa)\b/],
  ['business', /\b(mba|bba|bbm|pgdm|bms)\b/],
  ['science', /\b(bsc|msc)\b/],
  ['design', /\b(bdes|mdes|barch)\b/],
  ['arts', /\b(ba|ma)\b/],
  ['law', /\b(llb|llm)\b/],
  ['health', /\b(mbbs|bpharm|bds|bsc nursing)\b/],
];
const FIELD_RELATED: [Field, Field][] = [
  ['computing', 'engineering'],
  ['computing', 'math'],
  ['engineering', 'science'],
  ['math', 'science'],
  ['math', 'commerce'],
  ['commerce', 'business'],
  ['design', 'arts'],
];
const ANY_FIELD = /\b(any (stream|discipline|field|branch|specialization|specialisation|graduate|degree))\b/i;

/** Short codes that are also English words: only trusted in capitals ("IT", not "it is"). */
const CAPS_ONLY = ['it', 'cs', 'ai', 'hr', 'ba', 'ma', 'be', 'me', 'ca'];

const fieldText = (original: string) => {
  let s = ` ${original
    .toLowerCase()
    .replace(/\b([a-z])\.\s?(?=[a-z])/g, '$1')
    .replace(/\./g, '')
    .replace(/[^a-z0-9]+/g, ' ')} `;
  const caps = ` ${original.replace(/\./g, '').replace(/[^A-Za-z0-9]+/g, ' ')} `;
  for (const w of CAPS_ONLY) if (!caps.includes(` ${w.toUpperCase()} `)) s = s.replace(new RegExp(` ${w} `, 'g'), ' ');
  return s;
};

/** The fields a job's education text asks for, or [] when it names none (or accepts any). */
export function fieldsInJob(education: string | null | undefined): Field[] {
  if (!education || ANY_FIELD.test(education)) return [];
  const s = fieldText(education);
  return FIELD_WORDS.filter(([, re]) => re.test(s)).map(([f]) => f);
}

/** The fields a candidate's degree and field show. */
export function fieldsOfDegree(text: string): Field[] {
  const s = fieldText(text);
  const words = FIELD_WORDS.filter(([, re]) => re.test(s)).map(([f]) => f);
  // "B.Tech in Computer Science" is computing, not just engineering: the named field wins.
  if (words.length > 0) return words;
  return DEGREE_FIELD.filter(([, re]) => re.test(s)).map(([f]) => f);
}

export const FIELD_RELATED_CREDIT = 0.75;
export const FIELD_OTHER_CREDIT = 0.45;

/** 1 for a degree in a field the job asks for, 0.75 for a neighbouring field, else 0.45; null if not asked or unknown. */
export function fieldScore(asked: Field[], degrees: CandidateDegree[]): number | null {
  if (asked.length === 0 || degrees.length === 0) return null;
  const mine = new Set(degrees.flatMap((d) => fieldsOfDegree(d.text)));
  if (mine.size === 0) return null;
  if (asked.some((f) => mine.has(f))) return 1;
  const near = asked.some((a) => FIELD_RELATED.some(([x, y]) => (x === a && mine.has(y)) || (y === a && mine.has(x))));
  return near ? FIELD_RELATED_CREDIT : FIELD_OTHER_CREDIT;
}

const FIELD_NAMES: Record<Field, string> = {
  computing: 'computer science or IT',
  engineering: 'engineering',
  math: 'maths or statistics',
  science: 'science',
  commerce: 'commerce or finance',
  business: 'business or management',
  design: 'design',
  arts: 'arts or humanities',
  law: 'law',
  health: 'medicine or health',
};
export function fieldNames(fields: Field[]): string {
  return [...new Set(fields)].map((f) => FIELD_NAMES[f]).join(' or ');
}

// ---------------------------------------------------------------------------
// Industry / domain
// ---------------------------------------------------------------------------

const DOMAINS: [string, RegExp][] = [
  ['banking and finance', /\b(bank|banking|fintech|nbfc|lending|payments?|insurance|insurtech|wealth management|capital markets|stock broking)\b/i],
  ['healthcare', /\b(healthcare|health ?tech|hospital|clinical|pharma\w*|medical devices?|diagnostics)\b/i],
  ['retail and e-commerce', /\b(retail|e-?commerce|fmcg|d2c|marketplace|consumer goods)\b/i],
  ['education', /\b(edtech|ed-tech|education sector|e-?learning|k-12)\b/i],
  ['logistics', /\b(logistics|supply chain|warehous\w*|shipping|freight|last[- ]mile)\b/i],
  ['manufacturing', /\b(manufacturing|automotive|factory|plant operations|industrial)\b/i],
  ['telecom', /\b(telecom\w*|5g|network operator)\b/i],
  ['real estate', /\b(real estate|proptech|construction)\b/i],
  ['media and advertising', /\b(media house|media company|broadcast\w*|advertising agency|ad ?tech|publishing|entertainment|ott)\b/i],
  ['travel and hospitality', /\b(travel|hospitality|hotels?|airlines?|tourism)\b/i],
  ['energy', /\b(energy|oil and gas|renewables?|solar|power sector)\b/i],
];

/** Industries a text names. */
export function domainsIn(text: string): string[] {
  return DOMAINS.filter(([, re]) => re.test(text)).map(([d]) => d);
}
