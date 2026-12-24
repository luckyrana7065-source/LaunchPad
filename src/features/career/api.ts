import { z } from 'zod';
import type { CareerFitInput, Role } from '@/features/onboarding/types';
import { loadSkillCatalog } from '@/features/skills/catalog';
import { SprintMinutesSchema } from '@/features/sprints/types';
import { runQuery } from '@/lib/query';
import { requireUserId } from '@/lib/session';
import { createCatalog } from '@/lib/store/catalog';
import { createResource, factChanged } from '@/lib/store/resource';
import { keepOnPhone } from '@/lib/store/saved';
import { screenPart } from '@/lib/store/screen';
import { assertConfigured, supabase } from '@/lib/supabase';
import { CareerFitInputSchema, parseRoleRow, ROLE_SELECT, ROLE_SELECT_WITHOUT_NAMES, toCareerFitInput } from './mappers';

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

/** PostgREST's "no relationship found": the database doesn't have the role_skills → skills link yet. */
const NO_RELATIONSHIP = 'PGRST200';

const readRoles = (columns: string) => runQuery<unknown[]>(() => supabase.from('roles').select(columns).eq('active', true).order('title'));

async function fetchRoles(): Promise<unknown[]> {
  assertConfigured();
  try {
    return await readRoles(ROLE_SELECT);
  } catch (err) {
    if ((err as { code?: string }).code !== NO_RELATIONSHIP) throw err;
    // Before the migration that links the two: the names come from the skills list instead.
    type Row = { role_skills: { skill_slug: string }[] | null };
    const [rows, skills] = await Promise.all([readRoles(ROLE_SELECT_WITHOUT_NAMES), loadSkillCatalog()]);
    const names = new Map(skills.map((s) => [s.slug, { name: s.name }]));
    return (rows as Row[]).map((r) => ({ ...r, role_skills: (r.role_skills ?? []).map((s) => ({ ...s, skills: names.get(s.skill_slug) ?? null })) }));
  }
}

/** Active roles with their skills, kept on the phone until they change. */
export const roleCatalog = createCatalog<Role>('roles', {
  columns: ROLE_SELECT,
  fetch: fetchRoles,
  parse: (rows) => rows.map(parseRoleRow).filter((r): r is Role => r !== null),
});
export const loadRoles = () => roleCatalog.load();

// ---------------------------------------------------------------------------
// The person's goal, and the answers careers are ranked by
// ---------------------------------------------------------------------------

const GoalSchema = z.object({
  roleId: z.string().nullable(),
  /** null when none is chosen, or the role is no longer offered. */
  title: z.string().nullable(),
  /** How long they said they have each day. */
  dailyMinutes: SprintMinutesSchema.nullable(),
});
export type Goal = z.infer<typeof GoalSchema>;

type One<T> = T | T[] | null;
const one = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

async function loadGoal(): Promise<Goal> {
  type Row = { target_role_id: string | null; daily_minutes: unknown; roles: One<{ title: string }> };
  const readGoal = async () => {
    const userId = await requireUserId();
    return runQuery<Row | null>(() => supabase.from('onboarding_profiles').select('target_role_id, daily_minutes, roles(title)').eq('user_id', userId).maybeSingle());
  };
  const row = await screenPart('goal', readGoal);
  const minutes = SprintMinutesSchema.safeParse(row?.daily_minutes);
  return { roleId: row?.target_role_id ?? null, title: one(row?.roles ?? null)?.title ?? null, dailyMinutes: minutes.data ?? null };
}

/** The career goal, shared by Home, Career, Interview and sprints. */
export const myGoal = keepOnPhone('goal', createResource(loadGoal, { from: ['answers'] }), GoalSchema);

const FIT_COLUMNS = 'riasec_scores, riasec_swipes, work_values, education_level, experience_level, interested_role_ids';

async function loadFitInput(): Promise<CareerFitInput> {
  type Rows = { answers: unknown; skills: { skills: One<{ slug: string }> }[] };
  const readFit = async (): Promise<Rows> => {
    const userId = await requireUserId();
    const [answers, skills] = await Promise.all([
      runQuery(() => supabase.from('onboarding_profiles').select(FIT_COLUMNS).eq('user_id', userId).maybeSingle()),
      runQuery(() => supabase.from('user_skills').select('skills(slug)').eq('user_id', userId)),
    ]);
    return { answers, skills };
  };
  const { answers, skills } = await screenPart('fit', readFit);
  return toCareerFitInput(answers, skills.flatMap((row) => one(row.skills)?.slug ?? []));
}

/** The quiz answers and skills careers are ranked by. The ranking itself is worked out on the phone (fit.ts). */
export const myFitInput = keepOnPhone('fit', createResource(loadFitInput, { from: ['answers', 'skills'] }), CareerFitInputSchema);

// ---------------------------------------------------------------------------
// Choosing a path
// ---------------------------------------------------------------------------

/**
 * Saves the chosen target role and completes onboarding. The onboarding row is
 * written first so a user is never marked done without a target role. Only
 * full_name, age_confirmed_16_plus and onboarding_completed_at are
 * client-updatable on profiles.
 */
export async function chooseTargetRole(role: Pick<Role, 'id' | 'title'>, { switching = false }: { switching?: boolean } = {}): Promise<void> {
  assertConfigured();
  const userId = await requireUserId();
  const now = new Date().toISOString();
  if (switching) {
    // Already set up: only the goal changes; when onboarding was completed stays as it was.
    await runQuery(() => supabase.from('onboarding_profiles').update({ target_role_id: role.id }).eq('user_id', userId));
  } else {
    const goal = { target_role_id: role.id, completed_at: now };
    const saved = await runQuery(() => supabase.from('onboarding_profiles').update(goal).eq('user_id', userId).select('user_id'));
    // No row yet (quiz answers not saved): create a minimal one.
    if (!saved?.length) await runQuery(() => supabase.from('onboarding_profiles').upsert({ user_id: userId, ...goal }));
    await runQuery(() => supabase.from('profiles').update({ onboarding_completed_at: now }).eq('id', userId));
  }
  myGoal.update((g) => ({ ...g, roleId: role.id, title: role.title }));
  factChanged('goal');
}
