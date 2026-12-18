import type { Role } from '@/features/onboarding/types';

/**
 * OWNER: career fit workstream (C).
 * Loads active roles with their skills from public.roles + public.role_skills.
 */
export async function loadRoles(): Promise<Role[]> {
  throw new Error('loadRoles: not implemented yet');
}

/**
 * OWNER: career fit workstream (C).
 * Saves the chosen target role and marks onboarding complete
 * (onboarding_profiles.target_role_id/completed_at and profiles.onboarding_completed_at).
 */
export async function chooseTargetRole(_roleId: string): Promise<void> {
  throw new Error('chooseTargetRole: not implemented yet');
}
