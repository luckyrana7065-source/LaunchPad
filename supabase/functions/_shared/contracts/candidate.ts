// The candidate side of Job Fit, built from the user's résumé, skills and onboarding
// answers. Pure, so the Edge Functions and the app (live "75% → 84%" while tailoring)
// compute exactly the same score.
import type { CandidateProfile, SkillProgress } from './fit-evidence.ts';
import type { CandidateFitInput } from './job.ts';
import { EMPTY_RESUME, type ResumeContent, ResumeContentSchema } from './resume.ts';
import { parseEducationLevel } from './job-fit.ts';
import { INTERNSHIP_TITLE, monthIndex, resumeSkills, resumeToPlainText, yearsOfExperience } from './resume-text.ts';

/** onboarding_profiles columns used for Job Fit. */
export type OnboardingFitRow = {
  education_level: number | null;
  experience_level: string | null;
  /** Exact total in months; absent or null on answers given before the quiz asked it exactly. */
  experience_months?: number | null;
  preferred_city: string | null;
  open_to_relocate: boolean | null;
  remote_preferred: boolean | null;
};

/** onboarding_profiles.experience_level (enum public.experience_level) → years. */
export const EXPERIENCE_LEVEL_YEARS: Record<string, number> = {
  none: 0,
  internship: 0.25,
  lt_1: 0.5,
  y1_3: 2,
  y3_plus: 4,
};

/** A degree still in progress counts as earned when it ends within this many months (final year). */
export const FINAL_YEAR_MONTHS = 12;

/**
 * Highest education level the résumé's Education section shows, on the 1..5 scale. A degree still in
 * progress counts once it is in its final year (fresher posts take final-year students); earlier, it
 * counts one level lower ("pursuing B.Tech" is not yet a graduate).
 */
export function resumeEducationLevel(resume: ResumeContent, now: Date): number | null {
  const nowIdx = now.getUTCFullYear() * 12 + now.getUTCMonth();
  let best: number | null = null;
  for (const e of resume.education) {
    const level = parseEducationLevel(e.degree);
    if (level === null) continue;
    const end = e.endDate === null ? null : monthIndex(e.endDate, 'end', now);
    const done = end !== null && end - nowIdx <= FINAL_YEAR_MONTHS;
    const counted = done ? level : Math.max(1, level - 1);
    best = best === null ? counted : Math.max(best, counted);
  }
  return best;
}

/**
 * The résumé section by section, for evidence-based Job Fit (fit-evidence.ts). Contact details,
 * college names and dates of birth are left out on purpose: they say nothing about fit and are
 * where bias creeps in. Roles without a valid start, or with an invalid end, are left out, as
 * in yearsOfExperience; a current role ends "now".
 */
export function candidateProfile(resume: ResumeContent, now: Date): CandidateProfile {
  const nowMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const roles = resume.experience.flatMap((x) => {
    const start = monthIndex(x.startDate, 'start', now);
    const endRaw = x.endDate === null ? nowMonth : monthIndex(x.endDate, 'end', now);
    if (start === null || endRaw === null) return [];
    const end = Math.min(endRaw, nowMonth);
    if (start > end) return [];
    return [{ title: x.title, text: [x.title, x.company, ...x.bullets].join('\n'), start, end, internship: INTERNSHIP_TITLE.test(x.title) }];
  });
  return {
    nowMonth,
    headline: resume.headline,
    roles,
    projects: resume.projects.map((p) => [p.name, p.role, ...p.bullets].join('\n')),
    certifications: resume.certifications.map((c) => [c.name, c.issuer].join(' ')),
    degrees: resume.education.map((e) => ({ text: [e.degree, e.field].join(' '), level: parseEducationLevel(e.degree) })),
    otherText: [resume.summary, ...resume.achievements].join('\n'),
  };
}

/**
 * Stored résumé JSON is trusted only as far as it parses. A section that
 * doesn't match the schema falls back to empty, so one bad field can't hide
 * the rest of the résumé from the fit score.
 */
export function coerceResume(content: unknown): ResumeContent {
  const whole = ResumeContentSchema.safeParse(content);
  if (whole.success) return whole.data;
  if (!content || typeof content !== 'object' || Array.isArray(content)) return EMPTY_RESUME;
  const raw = content as Record<string, unknown>;
  const out: Record<string, unknown> = { ...EMPTY_RESUME };
  for (const [key, schema] of Object.entries(ResumeContentSchema.shape)) {
    const part = schema.safeParse(raw[key]);
    if (part.success) out[key] = part.data;
  }
  return out as ResumeContent;
}

function dedupeCaseInsensitive(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const s = typeof n === 'string' ? n.trim() : '';
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out;
}

export type CandidateSources = {
  resume: ResumeContent | null;
  skillNames: string[];
  onboarding: OnboardingFitRow | null;
  /** Skills verified and practised in sprints (formula 6). Left out: none. */
  progress?: SkillProgress;
};

/**
 * Pure: the CandidateFitInput, or null when there is nothing to score against
 * (no résumé and no skills). Years come from résumé dates when they give any,
 * otherwise from the onboarding answer: its exact months, or else its level.
 */
export function buildCandidate(src: CandidateSources, now: Date): CandidateFitInput | null {
  const verified = dedupeCaseInsensitive([...(src.progress?.verified ?? [])]);
  const practised = dedupeCaseInsensitive([...(src.progress?.practised ?? [])]);
  // A verified skill is on the profile (the badge adds it), even if it was taken off the list later.
  const skills = dedupeCaseInsensitive([...(src.resume ? resumeSkills(src.resume) : []), ...src.skillNames, ...verified]);
  if (!src.resume && skills.length === 0) return null;

  const resumeYears = src.resume ? yearsOfExperience(src.resume, now) : 0;
  const months = src.onboarding?.experience_months;
  const levelYears =
    typeof months === 'number' && Number.isFinite(months) && months >= 0 ? months / 12 : (EXPERIENCE_LEVEL_YEARS[src.onboarding?.experience_level ?? ''] ?? 0);
  const yearsExperience = Number.isFinite(resumeYears) && resumeYears > 0 ? resumeYears : levelYears;

  const ob = src.onboarding;
  const education = ob?.education_level;
  const answered = typeof education === 'number' && education >= 1 && education <= 5 ? education : null;
  // The higher of what onboarding says and what the résumé shows, as a recruiter would read it.
  const fromResume = src.resume ? resumeEducationLevel(src.resume, now) : null;
  const educationLevel = answered === null ? fromResume : fromResume === null ? answered : Math.max(answered, fromResume);
  return {
    skills,
    // Without contact details: a name or email address must never match a skill or keyword.
    resumeText: src.resume ? resumeToPlainText({ ...src.resume, contact: EMPTY_RESUME.contact }) : '',
    yearsExperience,
    educationLevel,
    city: ob?.preferred_city?.trim() || null,
    openToRelocate: ob?.open_to_relocate ?? null,
    remotePreferred: ob?.remote_preferred ?? null,
    ...(src.resume ? { profile: candidateProfile(src.resume, now) } : {}),
    ...(verified.length ? { verifiedSkills: verified } : {}),
    ...(practised.length ? { practisedSkills: practised } : {}),
  };
}
