import { draftAnswersSchema, LIMITS } from './quiz/schema';
import { EMPTY_ANSWERS, INTEREST_CARDS, type OnboardingAnswers } from './types';

/** public.onboarding_profiles as read back for a retake (only the columns the quiz asks about). */
export type SavedOnboardingRow = {
  current_status?: string | null;
  education_level?: number | null;
  field_of_study?: string | null;
  graduation_year?: number | null;
  experience_level?: string | null;
  experience_months?: number | null;
  riasec_swipes?: Record<string, unknown> | null;
  work_values?: string[] | null;
  interested_role_ids?: string[] | null;
  custom_roles?: string[] | null;
  preferred_city?: string | null;
  country_code?: string | null;
  open_to_relocate?: boolean | null;
  remote_preferred?: boolean | null;
  expected_salary?: number | string | null;
  salary_currency?: string | null;
  interview_confidence?: number | null;
  daily_minutes?: number | null;
  resume_source?: string | null;
};

export type SavedSkill = { id: string; slug: string; name: string; source: string | null };

export const SAVED_ANSWER_COLUMNS =
  'current_status, education_level, field_of_study, graduation_year, experience_level, riasec_swipes, work_values, ' +
  'interested_role_ids, custom_roles, preferred_city, country_code, open_to_relocate, remote_preferred, expected_salary, ' +
  'salary_currency, interview_confidence, daily_minutes, resume_source';

const cardIds = new Set<string>(INTEREST_CARDS.map((c) => c.id));

/**
 * Turns saved answers back into quiz answers, so a retake starts from what the person said before.
 * Anything that no longer fits the quiz (a removed interest card, an old value) is dropped field by
 * field rather than failing the whole retake.
 */
export function toSavedAnswers(fullName: string, row: SavedOnboardingRow | null, skills: SavedSkill[]): OnboardingAnswers {
  const r = row ?? {};
  const swipes = Object.fromEntries(
    Object.entries(r.riasec_swipes ?? {}).filter(([k, v]) => cardIds.has(k) && (v === 0 || v === 1 || v === 2)),
  );
  const candidate: Record<string, unknown> = {
    fullName: fullName.slice(0, 80),
    currentStatus: r.current_status ?? null,
    educationLevel: r.education_level ?? null,
    fieldOfStudy: r.field_of_study ?? '',
    graduationYear: r.graduation_year ?? null,
    experienceLevel: r.experience_level ?? null,
    experienceMonths: r.experience_months ?? null,
    skills: skills.slice(0, LIMITS.skills).map((s) => ({ slug: s.slug, name: s.name, custom: s.source === 'custom' })),
    riasecSwipes: swipes,
    workValues: r.work_values ?? [],
    interestedRoleIds: r.interested_role_ids ?? [],
    customRoles: r.custom_roles ?? [],
    preferredCity: r.preferred_city ?? '',
    countryCode: r.country_code ?? EMPTY_ANSWERS.countryCode,
    openToRelocate: r.open_to_relocate ?? null,
    remotePreferred: r.remote_preferred ?? null,
    expectedSalary: r.expected_salary == null ? null : Number(r.expected_salary),
    salaryCurrency: r.salary_currency ?? EMPTY_ANSWERS.salaryCurrency,
    interviewConfidence: r.interview_confidence ?? null,
    dailyMinutes: r.daily_minutes ?? null,
    resumeSource: r.resume_source ?? null,
  };
  const answers = { ...EMPTY_ANSWERS } as Record<string, unknown>;
  const shape = draftAnswersSchema.shape as Record<string, { safeParse: (v: unknown) => { success: boolean; data?: unknown } }>;
  for (const [key, value] of Object.entries(candidate)) {
    const parsed = shape[key]?.safeParse(value);
    if (parsed?.success) answers[key] = parsed.data;
  }
  return answers as OnboardingAnswers;
}

/** Skills the person had before the retake and deselected during it. */
export function removedSkillIds(before: SavedSkill[], after: OnboardingAnswers): string[] {
  const kept = new Set(after.skills.map((s) => s.slug));
  return before.slice(0, LIMITS.skills).filter((s) => !kept.has(s.slug)).map((s) => s.id);
}
