import type { CareerFitInput, Role } from '@/features/onboarding/types';
import { withRetry } from '@/lib/retry';
import { assertConfigured, supabase } from '@/lib/supabase';
import { parseRoleRow, ROLE_SELECT, toCareerFitInput } from './mappers';

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

let rolesCache: Role[] | null = null;
let rolesInFlight: Promise<Role[]> | null = null;

/**
 * Active roles with their skills, in one query. Cached in memory for the
 * session (roles are reference data); concurrent callers share one request.
 */
export async function loadRoles(opts: { force?: boolean } = {}): Promise<Role[]> {
  if (rolesCache && !opts.force) return rolesCache;
  if (rolesInFlight && !opts.force) return rolesInFlight;
  assertConfigured();
  const request = withRetry(async () => {
    const { data, error } = await supabase.from('roles').select(ROLE_SELECT).eq('active', true).order('title');
    if (error) throw error;
    return (data ?? []).map(parseRoleRow).filter((r): r is Role => r !== null);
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
export async function loadCareerFitInput(): Promise<CareerFitInput> {
  assertConfigured();
  const userId = await currentUserId();
  const [profileRes, skillsRes] = await Promise.all([
    withRetry(async () => {
      const res = await supabase
        .from('onboarding_profiles')
        .select('riasec_scores, riasec_swipes, work_values, education_level, experience_level, interested_role_ids')
        .eq('user_id', userId)
        .maybeSingle();
      if (res.error) throw res.error;
      return res.data;
    }),
    withRetry(async () => {
      const res = await supabase.from('user_skills').select('skills(slug)').eq('user_id', userId);
      if (res.error) throw res.error;
      return res.data ?? [];
    }),
  ]);
  const slugs = (skillsRes as { skills: { slug?: string } | { slug?: string }[] | null }[]).flatMap((row) => {
    const s = row.skills;
    const list = Array.isArray(s) ? s : s ? [s] : [];
    return list.map((x) => x.slug).filter((x): x is string => typeof x === 'string');
  });
  return toCareerFitInput(profileRes, slugs);
}

/**
 * Display names for skill slugs (standard skills are readable by everyone).
 * Best effort: returns what it can and never throws, since the UI can fall
 * back to a humanized slug.
 */
export async function loadSkillNames(slugs: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(slugs)];
  if (unique.length === 0) return {};
  try {
    assertConfigured();
    const { data, error } = await supabase.from('skills').select('slug, name').in('slug', unique);
    if (error) return {};
    return Object.fromEntries((data ?? []).map((r: { slug: string; name: string }) => [r.slug, r.name]));
  } catch {
    return {};
  }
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
export async function chooseTargetRole(roleId: string): Promise<void> {
  assertConfigured();
  const userId = await currentUserId();
  const now = new Date().toISOString();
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
