import type { CareerFitInput, Role } from '@/features/onboarding/types';
import { withRetry } from '@/lib/retry';
import { assertConfigured, supabase } from '@/lib/supabase';
import { parseRoleRow, ROLE_SELECT, ROLE_SELECT_WITH_NAMES, toCareerFitInput } from './mappers';

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

let rolesCache: Role[] | null = null;
let rolesInFlight: Promise<Role[]> | null = null;

/** Skill display names by slug. Reference data: filled by every query that brings names along. */
const skillNameCache = new Map<string, string>();
function rememberNames(pairs: Iterable<[string, string | undefined]>) {
  for (const [slug, name] of pairs) if (slug && name) skillNameCache.set(slug, name);
}

/** PostgREST's "no relationship found": the database doesn't have the role_skills → skills link yet. */
const NO_RELATIONSHIP = 'PGRST200';

/**
 * Active roles with their skills, in one query. Cached in memory for the
 * session (roles are reference data); concurrent callers share one request.
 */
export async function loadRoles(opts: { force?: boolean } = {}): Promise<Role[]> {
  if (rolesCache && !opts.force) return rolesCache;
  if (rolesInFlight && !opts.force) return rolesInFlight;
  assertConfigured();
  const request = withRetry(async () => {
    type RolesResult = { data: unknown[] | null; error: { code?: string; message: string } | null };
    const fetchRoles = async (cols: string) => (await supabase.from('roles').select(cols).eq('active', true).order('title')) as unknown as RolesResult;
    let res = await fetchRoles(ROLE_SELECT_WITH_NAMES);
    // Before the migration that links role_skills to skills, ask without names (loadSkillNames fills them).
    if (res.error?.code === NO_RELATIONSHIP) res = await fetchRoles(ROLE_SELECT);
    if (res.error) throw res.error;
    const roles = (res.data ?? []).map(parseRoleRow).filter((r): r is Role => r !== null);
    rememberNames(roles.flatMap((r) => r.skills.map((s): [string, string | undefined] => [s.skillSlug, s.name])));
    return roles;
  });
  rolesInFlight = request;
  try {
    const roles = await request;
    // Don't cache an empty list: it's more likely a seeding problem than the truth.
    if (roles.length > 0) rolesCache = roles;
    return roles;
  } finally {
    if (rolesInFlight === request) rolesInFlight = null;
  }
}

/** For tests and sign-out. */
export function clearRolesCache() {
  rolesCache = null;
  rolesInFlight = null;
  skillNameCache.clear();
}

// ---------------------------------------------------------------------------
// The user's fit input
// ---------------------------------------------------------------------------

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (error || !id) throw Object.assign(new Error('Not signed in'), { code: 'session_expired' });
  return id;
}

/** Loads the signed-in user's onboarding answers and skill slugs. */
/** The person's answers for ranking careers, and the goal they chose (one read of their profile). */
export async function loadCareerFitInput(): Promise<{ input: CareerFitInput; targetRoleId: string | null }> {
  assertConfigured();
  const userId = await currentUserId();
  const [profileRes, skillsRes] = await Promise.all([
    withRetry(async () => {
      const res = await supabase
        .from('onboarding_profiles')
        .select('riasec_scores, riasec_swipes, work_values, education_level, experience_level, interested_role_ids, target_role_id')
        .eq('user_id', userId)
        .maybeSingle();
      if (res.error) throw res.error;
      return res.data;
    }),
    withRetry(async () => {
      const res = await supabase.from('user_skills').select('skills(slug, name)').eq('user_id', userId);
      if (res.error) throw res.error;
      return res.data ?? [];
    }),
  ]);
  type SkillRef = { slug?: string; name?: string };
  const refs = (skillsRes as { skills: SkillRef | SkillRef[] | null }[]).flatMap((row) => {
    const s = row.skills;
    return Array.isArray(s) ? s : s ? [s] : [];
  });
  rememberNames(refs.map((x): [string, string | undefined] => [x.slug ?? '', x.name]));
  const slugs = refs.map((x) => x.slug).filter((x): x is string => typeof x === 'string');
  const targetRoleId = (profileRes as { target_role_id?: string | null } | null)?.target_role_id ?? null;
  return { input: toCareerFitInput(profileRes, slugs), targetRoleId };
}

/**
 * Display names for skill slugs (standard skills are readable by everyone).
 * Best effort: returns what it can and never throws, since the UI can fall
 * back to a humanized slug.
 */
export async function loadSkillNames(slugs: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(slugs)];
  const known = () => Object.fromEntries(unique.flatMap((s) => (skillNameCache.has(s) ? [[s, skillNameCache.get(s)!]] : [])));
  // Usually every name arrived with the roles or the user's skills: no request at all.
  const missing = unique.filter((s) => !skillNameCache.has(s));
  if (missing.length === 0) return known();
  try {
    assertConfigured();
    const { data, error } = await supabase.from('skills').select('slug, name').in('slug', missing);
    if (!error) rememberNames((data ?? []).map((r: { slug: string; name: string }): [string, string] => [r.slug, r.name]));
  } catch {
    // Best effort: the UI falls back to a humanized slug.
  }
  return known();
}

// ---------------------------------------------------------------------------
// Choosing a path
// ---------------------------------------------------------------------------

/**
 * Saves the chosen target role and completes onboarding. The onboarding row is
 * written first so a user is never marked done without a target role. Only
 * full_name, age_confirmed_16_plus and onboarding_completed_at are
 * client-updatable on profiles.
 */
export async function chooseTargetRole(roleId: string, { switching = false }: { switching?: boolean } = {}): Promise<void> {
  assertConfigured();
  const userId = await currentUserId();
  const now = new Date().toISOString();
  if (switching) {
    // Already set up: only the goal changes; when onboarding was completed stays as it was.
    await withRetry(async () => {
      const { error } = await supabase.from('onboarding_profiles').update({ target_role_id: roleId }).eq('user_id', userId);
      if (error) throw error;
    });
    return;
  }
  await withRetry(async () => {
    const { data, error } = await supabase
      .from('onboarding_profiles')
      .update({ target_role_id: roleId, completed_at: now })
      .eq('user_id', userId)
      .select('user_id');
    if (error) throw error;
    // No row yet (quiz answers not saved): create a minimal one.
    if (!data || data.length === 0) {
      const ins = await supabase.from('onboarding_profiles').upsert({ user_id: userId, target_role_id: roleId, completed_at: now });
      if (ins.error) throw ins.error;
    }
  });
  await withRetry(async () => {
    const { error } = await supabase.from('profiles').update({ onboarding_completed_at: now }).eq('id', userId);
    if (error) throw error;
  });
}

/** The role the person chose as their goal, or null if none (or it was removed from the catalogue). */
export async function loadTargetRoleId(): Promise<string | null> {
  assertConfigured();
  const userId = await currentUserId();
  return withRetry(async () => {
    const { data, error } = await supabase.from('onboarding_profiles').select('target_role_id').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return (data as { target_role_id?: string | null } | null)?.target_role_id ?? null;
  });
}
