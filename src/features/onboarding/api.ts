import { withRetry } from '@/lib/retry';
import { assertConfigured, supabase } from '@/lib/supabase';
import { riasecScoresSchema, submitAnswersSchema, type SubmitAnswers } from './quiz/schema';
import { removedSkillIds, SAVED_ANSWER_COLUMNS, toSavedAnswers, type SavedOnboardingRow, type SavedSkill } from './saved-answers';
import type { OnboardingAnswers, RiasecScores } from './types';

type DbResult = { error: { message: string; code?: string } | null; status?: number };

/** Turns a Supabase `{ error }` result into a thrown error that withRetry and toFriendlyError understand. */
/** Like unwrap, but returns the rows. */
function unwrapData<T extends DbResult & { data?: unknown }>(res: T): T['data'] {
  return unwrap(res).data;
}

function unwrap<T extends DbResult>(res: T): T {
  if (res.error) {
    throw Object.assign(new Error(res.error.message), { code: res.error.code, status: res.status });
  }
  return res;
}

/** snake_case row for public.onboarding_profiles. target_role_id and completed_at are set later by career-paths. */
export function toOnboardingRow(userId: string, a: SubmitAnswers, riasec: RiasecScores) {
  return {
    user_id: userId,
    current_status: a.currentStatus,
    education_level: a.educationLevel,
    field_of_study: a.fieldOfStudy,
    graduation_year: a.graduationYear,
    experience_level: a.experienceLevel,
    riasec_swipes: a.riasecSwipes,
    riasec_scores: riasec,
    work_values: a.workValues,
    interested_role_ids: a.interestedRoleIds,
    custom_roles: a.customRoles,
    preferred_city: a.preferredCity,
    country_code: a.countryCode,
    open_to_relocate: a.openToRelocate,
    remote_preferred: a.remotePreferred,
    expected_salary: a.expectedSalary,
    salary_currency: a.salaryCurrency,
    interview_confidence: a.interviewConfidence,
    daily_minutes: a.dailyMinutes,
    resume_source: a.resumeSource,
  };
}

const SKILL_CONCURRENCY = 4;

/**
 * True when the quiz answers are already saved (the user finished the quiz
 * but has not picked a path yet). Used to resume on career paths instead of
 * restarting the quiz after the app is closed. Never throws: on any failure
 * the quiz simply shows, which is always safe.
 */
export async function hasSavedQuizAnswers(): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('onboarding_profiles').select('riasec_scores').maybeSingle();
    return !error && data?.riasec_scores != null;
  } catch {
    return false;
  }
}

/**
 * OWNER: onboarding workstream (A).
 * Upserts the quiz answers into public.onboarding_profiles, saves the name
 * on public.profiles and adds skills via the add_skill RPC.
 *
 * Every step is idempotent (update, upsert, add_skill de-duplicates), so a
 * retry after a partial failure is safe. Does not mark onboarding complete:
 * that happens when the user picks a target role.
 */
export async function saveOnboardingAnswers(answers: OnboardingAnswers, riasec: RiasecScores): Promise<void> {
  assertConfigured();
  const parsed = submitAnswersSchema.safeParse(answers);
  const scores = riasecScoresSchema.safeParse(riasec);
  if (!parsed.success || !scores.success) {
    throw Object.assign(new Error('Onboarding answers failed validation'), { code: 'validation_failed' });
  }
  const a = parsed.data;

  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw Object.assign(new Error('No session'), { code: 'session_expired' });

  await withRetry(async () => unwrap(await supabase.from('profiles').update({ full_name: a.fullName }).eq('id', userId)));

  await withRetry(async () =>
    unwrap(await supabase.from('onboarding_profiles').upsert(toOnboardingRow(userId, a, scores.data), { onConflict: 'user_id' })),
  );

  // De-duplicate by name (case-insensitive) so we don't call the RPC twice for one skill.
  const names = [...new Map(a.skills.map((s) => [s.name.toLowerCase(), s.name])).values()];
  for (let i = 0; i < names.length; i += SKILL_CONCURRENCY) {
    await Promise.all(
      names
        .slice(i, i + SKILL_CONCURRENCY)
        .map((skill_name) => withRetry(async () => unwrap(await supabase.rpc('add_skill', { skill_name })))),
    );
  }
}

/** What a retake starts from: the saved answers, and the skills behind them (to tell which were removed). */
export type SavedQuiz = { answers: OnboardingAnswers; skills: SavedSkill[] };

/** The signed-in person's saved quiz answers, for "Retake the career quiz". */
export async function loadSavedQuiz(): Promise<SavedQuiz> {
  assertConfigured();
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw Object.assign(new Error('No session'), { code: 'session_expired' });
  const [profile, row, skillRows] = await Promise.all([
    withRetry(async () => unwrapData(await supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle())),
    withRetry(async () => unwrapData(await supabase.from('onboarding_profiles').select(SAVED_ANSWER_COLUMNS).eq('user_id', userId).maybeSingle())),
    withRetry(async () =>
      unwrapData(await supabase.from('user_skills').select('skill_id, added_at, skills(slug, name, source)').eq('user_id', userId).order('added_at')),
    ),
  ]);
  type SkillJoin = { slug: string; name: string; source: string | null };
  const skills: SavedSkill[] = ((skillRows ?? []) as { skill_id: string; skills: SkillJoin | SkillJoin[] | null }[]).flatMap((r) => {
    const s = Array.isArray(r.skills) ? r.skills[0] : r.skills;
    return s ? [{ id: r.skill_id, slug: s.slug, name: s.name, source: s.source }] : [];
  });
  const name = (profile as { full_name?: string | null } | null)?.full_name ?? '';
  return { answers: toSavedAnswers(name, row as SavedOnboardingRow | null, skills), skills };
}

/** Saves a retake: the same as the first save, plus removing skills the person deselected. */
export async function saveRetakenQuiz(answers: OnboardingAnswers, riasec: RiasecScores, before: SavedSkill[]): Promise<void> {
  await saveOnboardingAnswers(answers, riasec);
  const removed = removedSkillIds(before, answers);
  if (removed.length === 0) return;
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw Object.assign(new Error('No session'), { code: 'session_expired' });
  await withRetry(async () => unwrap(await supabase.from('user_skills').delete().eq('user_id', userId).in('skill_id', removed)));
}
