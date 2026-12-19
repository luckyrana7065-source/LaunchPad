import { i18n } from '@/i18n';
import {
  EXPERIENCE_LEVELS,
  INTEREST_CARDS,
  RIASEC_LETTERS,
  type CareerFitInput,
  type CareerFitResult,
  type EducationLevel,
  type ExperienceLevel,
  type RiasecLetter,
  type RiasecScores,
  type Role,
  type RoleSkill,
  type SwipeValue,
  type WorkValue,
} from '@/features/onboarding/types';

/**
 * Career Path Fit engine. Pure functions only (no I/O), so it can be unit
 * tested, tuned and later moved server-side unchanged.
 *
 *   Career Fit = 100 × (0.35·I + 0.30·S + 0.15·V + 0.10·R + 0.10·D)  (+5 if shortlisted)
 *
 * Every component is 0..1 and is shown to the user as the "why".
 */
export const FIT_WEIGHTS = {
  interest: 0.35,
  skills: 0.3,
  values: 0.15,
  readiness: 0.1,
  demand: 0.1,
} as const;

/**
 * Points added to roles the user said they were interested in during the quiz
 * (input.interestedRoleIds). Small on purpose: it nudges a role the user already
 * likes above a near tie without letting a poor fit leapfrog a strong one.
 * The final score is capped at 100.
 */
export const INTERESTED_ROLE_BOOST = 5;

/** Skills that are not required for a role count half as much as required ones. */
export const OPTIONAL_SKILL_FACTOR = 0.5;

/** Weights for the user's 1st, 2nd and 3rd most important work values. */
export const VALUE_RANK_WEIGHTS = [3, 2, 1] as const;

/** Neutral score used whenever we simply don't know (no answer, flat profile). */
const NEUTRAL = 0.5;

export type FitComponents = CareerFitResult['components'];

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Canonical form for skill matching. Private custom skills are stored as `slug~<user id>`. */
export function normalizeSkillSlug(slug: string): string {
  return slug.trim().toLowerCase().split('~')[0];
}

// ---------------------------------------------------------------------------
// RIASEC
// ---------------------------------------------------------------------------

const CARDS_PER_LETTER: Record<RiasecLetter, number> = RIASEC_LETTERS.reduce(
  (acc, l) => ({ ...acc, [l]: INTEREST_CARDS.filter((c) => c.letter === l).length }),
  {} as Record<RiasecLetter, number>,
);
const CARD_LETTER = new Map<string, RiasecLetter>(INTEREST_CARDS.map((c) => [c.id, c.letter]));

/**
 * Per letter: sum of swipe values for that letter's cards ÷ the maximum
 * possible (2 × number of that letter's cards). Unknown card ids are ignored and
 * unanswered cards count as 0, so every letter is 0..1.
 */
export function computeRiasecScores(swipes: Record<string, SwipeValue>): RiasecScores {
  const sums = Object.fromEntries(RIASEC_LETTERS.map((l) => [l, 0])) as RiasecScores;
  for (const [id, raw] of Object.entries(swipes ?? {})) {
    const letter = CARD_LETTER.get(id);
    if (!letter) continue;
    const v = Number(raw);
    if (!Number.isFinite(v)) continue;
    sums[letter] += Math.min(2, Math.max(0, v));
  }
  const out = {} as RiasecScores;
  for (const l of RIASEC_LETTERS) {
    const max = 2 * CARDS_PER_LETTER[l];
    out[l] = max > 0 ? clamp01(sums[l] / max) : 0;
  }
  return out;
}

/** The user's strongest letters, highest first (ties keep R-I-A-S-E-C order). Zero scores are skipped. */
export function topRiasecLetters(scores: RiasecScores, n = 2): RiasecLetter[] {
  return [...RIASEC_LETTERS]
    .filter((l) => (scores[l] ?? 0) > 0)
    .sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0))
    .slice(0, n);
}

/** "Thinker", in the current language. */
export function riasecName(letter: RiasecLetter): string {
  return i18n.t(`career:riasec.${letter}.name`);
}

/** "Thinker + Organizer" */
export function riasecLabel(letters: RiasecLetter[]): string {
  return letters.map(riasecName).join(' + ');
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

/**
 * I: interest similarity = Pearson correlation between the user's and the
 * role's RIASEC vectors, mapped to 0..1 with (r + 1) / 2.
 *
 * Why not plain cosine: RIASEC scores are all positive, so cosine similarity
 * between almost any two profiles lands around 0.8–0.95 and barely separates
 * roles. Pearson is cosine on mean-centered vectors: it compares the *shape*
 * of the profile (which letters are above the person's own average), which is
 * how Holland codes are read, and it ignores how generous someone was with
 * likes overall. It stays explainable: 1 = same high and low letters,
 * 0.5 = unrelated, 0 = opposite.
 *
 * If either vector is flat (zero variance, e.g. the user disliked or loved
 * everything), correlation is undefined, so we return a neutral 0.5.
 */
export function interestScore(user: RiasecScores, role: RiasecScores): number {
  const u = RIASEC_LETTERS.map((l) => clamp01(user?.[l] ?? 0));
  const r = RIASEC_LETTERS.map((l) => clamp01(role?.[l] ?? 0));
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const mu = mean(u);
  const mr = mean(r);
  let cov = 0;
  let vu = 0;
  let vr = 0;
  for (let i = 0; i < u.length; i++) {
    const du = u[i] - mu;
    const dr = r[i] - mr;
    cov += du * dr;
    vu += du * du;
    vr += dr * dr;
  }
  const EPS = 1e-9;
  if (vu < EPS || vr < EPS) return NEUTRAL;
  const corr = Math.max(-1, Math.min(1, cov / Math.sqrt(vu * vr)));
  return clamp01((corr + 1) / 2);
}

const skillWeight = (s: RoleSkill) => clamp01(s.importance) * (s.required ? 1 : OPTIONAL_SKILL_FACTOR);

/**
 * S: Σ weight of role skills the user has ÷ Σ weight of all role skills, where
 * weight = importance × (1 for required, 0.5 for nice-to-have). A role with no
 * listed skills is neutral (0.5): we can't say the user is or isn't ready.
 */
export function skillsScore(userSkillSlugs: Iterable<string>, roleSkills: RoleSkill[]): number {
  const have = new Set([...userSkillSlugs].map(normalizeSkillSlug));
  let total = 0;
  let matched = 0;
  for (const s of roleSkills ?? []) {
    const w = skillWeight(s);
    total += w;
    if (have.has(normalizeSkillSlug(s.skillSlug))) matched += w;
  }
  return total > 0 ? clamp01(matched / total) : NEUTRAL;
}

/**
 * V: rank-weighted overlap. The user's top 3 values weigh 3/2/1 (only as many as
 * they gave); V = Σ weight of values the role offers ÷ Σ weights given.
 * Neutral 0.5 if they gave none.
 */
export function valuesScore(userValues: WorkValue[], roleValues: WorkValue[]): number {
  const given = dedupe(userValues ?? []).slice(0, VALUE_RANK_WEIGHTS.length);
  if (given.length === 0) return NEUTRAL;
  const offered = new Set(roleValues ?? []);
  let total = 0;
  let hit = 0;
  given.forEach((v, i) => {
    total += VALUE_RANK_WEIGHTS[i];
    if (offered.has(v)) hit += VALUE_RANK_WEIGHTS[i];
  });
  return clamp01(hit / total);
}

/** 1 if at or above the bar, 0.5 if exactly one level below, else 0. */
function levelReadiness(have: number, need: number): number {
  if (have >= need) return 1;
  if (have === need - 1) return 0.5;
  return 0;
}

const EXPERIENCE_ORDER = EXPERIENCE_LEVELS.map((e) => e.id) as ExperienceLevel[];

export function educationReadiness(level: EducationLevel | null, min: EducationLevel): number {
  return level == null ? NEUTRAL : levelReadiness(level, min);
}

export function experienceReadiness(level: ExperienceLevel | null, entry: ExperienceLevel): number {
  const have = level == null ? -1 : EXPERIENCE_ORDER.indexOf(level);
  const need = EXPERIENCE_ORDER.indexOf(entry);
  if (have < 0 || need < 0) return NEUTRAL;
  return levelReadiness(have, need);
}

/** R: average of education and experience readiness (each neutral 0.5 when unknown). */
export function readinessScore(
  educationLevel: EducationLevel | null,
  experienceLevel: ExperienceLevel | null,
  role: Pick<Role, 'minEducation' | 'entryExperience'>,
): number {
  return (educationReadiness(educationLevel, role.minEducation) + experienceReadiness(experienceLevel, role.entryExperience)) / 2;
}

/** D: the role's demand index (0..1). */
export function demandScore(role: Pick<Role, 'demandIndex'>): number {
  return clamp01(role.demandIndex);
}

export function fitComponents(input: CareerFitInput, role: Role): FitComponents {
  return {
    interest: interestScore(input.riasec, role.riasec),
    skills: skillsScore(input.skillSlugs ?? [], role.skills),
    values: valuesScore(input.workValues, role.workValues),
    readiness: readinessScore(input.educationLevel, input.experienceLevel, role),
    demand: demandScore(role),
  };
}

/** Weighted sum → 0..100 integer, plus the shortlist boost, capped at 100. */
export function fitScore(components: FitComponents, interested = false): number {
  const raw = (Object.keys(FIT_WEIGHTS) as (keyof FitComponents)[]).reduce((s, k) => s + FIT_WEIGHTS[k] * clamp01(components[k]), 0);
  const score = Math.round(100 * raw + (interested ? INTERESTED_ROLE_BOOST : 0));
  return Math.min(100, Math.max(0, score));
}

// ---------------------------------------------------------------------------
// Explanations
// ---------------------------------------------------------------------------

// Explanation text is translated at call time (career:fit.*), so it follows the current language.
function valuePhrase(v: WorkValue): string {
  return i18n.t(`career:fit.values.${v}`);
}

function educationName(level: EducationLevel): string {
  return i18n.t(`career:fit.education.level${level}`);
}

function dedupe<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/** 2–4 short, plain-language reasons, strongest first. */
export function explainFit(input: CareerFitInput, role: Role, c: FitComponents, matched: string[], interested: boolean): string[] {
  const scored: { weight: number; text: string }[] = [];

  // Interests: name the user's strong letters that are also strong for the role.
  const userTop = topRiasecLetters(input.riasec, 2);
  const roleTop = new Set(topRiasecLetters(role.riasec, 3));
  const shared = userTop.filter((l) => roleTop.has(l));
  if (c.interest >= 0.6 && shared.length > 0) {
    scored.push({
      weight: FIT_WEIGHTS.interest * c.interest,
      text:
        shared.length > 1
          ? i18n.t('career:fit.matchesInterests', { types: riasecLabel(shared) })
          : i18n.t('career:fit.suitsSide', { type: riasecName(shared[0]) }),
    });
  } else if (c.interest >= 0.75) {
    scored.push({ weight: FIT_WEIGHTS.interest * c.interest, text: i18n.t('career:fit.enjoy') });
  }

  // Skills
  const keyCount = role.skills.length;
  if (keyCount > 0 && matched.length > 0) {
    scored.push({
      weight: FIT_WEIGHTS.skills * Math.max(c.skills, 0.4),
      text:
        matched.length === keyCount
          ? i18n.t('career:fit.allSkills', { count: keyCount })
          : i18n.t('career:fit.someSkills', { have: matched.length, total: keyCount }),
    });
  }

  // Values, in the user's order of importance
  const offered = new Set(role.workValues);
  const hits = dedupe(input.workValues ?? []).slice(0, 3).filter((v) => offered.has(v)).slice(0, 2);
  if (hits.length > 0) {
    const text =
      hits.length > 1
        ? i18n.t('career:fit.offersTwo', { first: valuePhrase(hits[0]), second: valuePhrase(hits[1]) })
        : i18n.t('career:fit.offersOne', { value: valuePhrase(hits[0]) });
    scored.push({ weight: FIT_WEIGHTS.values * Math.max(c.values, 0.5), text });
  }

  // Demand
  if (c.demand >= 0.75) scored.push({ weight: FIT_WEIGHTS.demand * c.demand, text: i18n.t('career:fit.highDemand') });
  else if (c.demand >= 0.55) scored.push({ weight: FIT_WEIGHTS.demand * c.demand * 0.8, text: i18n.t('career:fit.steadyDemand') });

  // Readiness
  if (c.readiness >= 1) scored.push({ weight: FIT_WEIGHTS.readiness * 0.9, text: i18n.t('career:fit.meetsEntry') });

  if (interested) scored.push({ weight: 0.03, text: i18n.t('career:fit.shortlist') });

  const reasons = scored.sort((a, b) => b.weight - a.weight).map((r) => r.text).slice(0, 4);

  // Always give at least two reasons, so the card never looks empty.
  const fallbacks = ([
    role.skills.length > 0 && matched.length === 0 ? i18n.t('career:fit.learnSkills', { count: Math.min(3, role.skills.length) }) : null,
    input.educationLevel != null && input.educationLevel < role.minEducation
      ? i18n.t('career:fit.usuallyNeeds', { education: educationName(role.minEducation) })
      : null,
    role.family ? i18n.t('career:fit.growingPath', { family: role.family }) : null,
    i18n.t('career:fit.realistic'),
  ] as (string | null)[]).filter((x): x is string => !!x);
  for (const f of fallbacks) {
    if (reasons.length >= 2) break;
    if (!reasons.includes(f)) reasons.push(f);
  }
  return reasons;
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

const byImportance = (a: RoleSkill, b: RoleSkill) => b.importance - a.importance || a.skillSlug.localeCompare(b.skillSlug);

export function scoreRole(input: CareerFitInput, role: Role): CareerFitResult {
  const have = new Set((input.skillSlugs ?? []).map(normalizeSkillSlug));
  const sorted = [...(role.skills ?? [])].sort(byImportance);
  const matchedSkills = sorted.filter((s) => have.has(normalizeSkillSlug(s.skillSlug))).map((s) => s.skillSlug);
  const missingSkills = sorted.filter((s) => s.required && !have.has(normalizeSkillSlug(s.skillSlug))).map((s) => s.skillSlug);
  const interested = (input.interestedRoleIds ?? []).includes(role.id);
  const components = fitComponents(input, role);
  return {
    role,
    score: fitScore(components, interested),
    components,
    matchedSkills,
    missingSkills,
    reasons: explainFit(input, role, components, matchedSkills, interested),
  };
}

/** Scores every role and sorts best first; ties go to higher demand, then title A–Z. */
export function rankCareers(input: CareerFitInput, roles: Role[]): CareerFitResult[] {
  return roles
    .map((r) => scoreRole(input, r))
    .sort((a, b) => b.score - a.score || b.role.demandIndex - a.role.demandIndex || a.role.title.localeCompare(b.role.title));
}
