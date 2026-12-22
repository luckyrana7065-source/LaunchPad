import type { Profile } from '@/auth/stage';
import { loadSkillNames } from '@/features/career/api';
import { withRetry } from '@/lib/retry';
import { assertConfigured, supabase } from '@/lib/supabase';
import type { PrefillSource } from './prefill';

/** Reads the data the résumé builder needs from other features' tables. */

async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw Object.assign(new Error('Not signed in'), { code: 'session_expired' });
  return id;
}

type OnboardingRow = NonNullable<PrefillSource['onboarding']> & { target_role_id: string | null };

/** The signed-in user's onboarding row, or null. Never throws for a missing row. */
export async function loadOnboarding(): Promise<OnboardingRow | null> {
  assertConfigured();
  const uid = await userId();
  return withRetry(async () => {
    const { data, error } = await supabase
      .from('onboarding_profiles')
      .select('current_status, education_level, field_of_study, graduation_year, preferred_city, target_role_id')
      .eq('user_id', uid)
      .maybeSingle();
    if (error) throw error;
    return (data as OnboardingRow | null) ?? null;
  });
}

export async function loadRoleTitle(roleId: string | null): Promise<string | null> {
  if (!roleId) return null;
  const { data } = await supabase.from('roles').select('title').eq('id', roleId).maybeSingle();
  return (data as { title?: string } | null)?.title ?? null;
}

/** The user's skills with display names and catalog categories. */
export async function loadUserSkills(): Promise<PrefillSource['skills']> {
  const uid = await userId();
  return withRetry(async () => {
    const { data, error } = await supabase.from('user_skills').select('added_at, skills(name, category)').eq('user_id', uid).order('added_at');
    if (error) throw error;
    return ((data ?? []) as { skills: unknown }[]).flatMap((row) => {
      const s = row.skills;
      const list = (Array.isArray(s) ? s : s ? [s] : []) as { name?: unknown; category?: unknown }[];
      return list
        .filter((x) => typeof x.name === 'string')
        .map((x) => ({ name: x.name as string, category: typeof x.category === 'string' ? x.category : null }));
    });
  });
}

export type ProfilePrefill = { source: PrefillSource; targetRoleId: string | null; targetRoleTitle: string | null };

/** Everything "Start from my profile" needs, in parallel. */
export async function loadProfilePrefill(profile: Profile | null): Promise<ProfilePrefill> {
  const [onboarding, skills] = await Promise.all([loadOnboarding(), loadUserSkills()]);
  const targetRoleId = onboarding?.target_role_id ?? null;
  const targetRoleTitle = await loadRoleTitle(targetRoleId).catch(() => null);
  return {
    targetRoleId,
    targetRoleTitle,
    source: {
      profile: profile ? { full_name: profile.full_name, email: profile.email, phone: profile.phone } : null,
      onboarding,
      targetRoleTitle,
      skills,
    },
  };
}

export type TargetKeywords = {
  keywords: string[];
  roleTitle: string | null;
  job: { id: string; title: string; company: string | null } | null;
};

function dedupe(xs: string[]): string[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = x.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The ATS keywords for a job: its must-have then nice-to-have skills, de-duplicated, at most 30. */
export function jobAtsKeywords(job: { required_skills: string[] | null; preferred_skills: string[] | null }): string[] {
  return dedupe([...(job.required_skills ?? []), ...(job.preferred_skills ?? [])]).slice(0, 30);
}

/**
 * Keywords the ATS check looks for. A job (from the jobs workstream) wins over
 * the résumé's target role: required + preferred skills. Otherwise the target
 * role's skills, required ones first. Best effort: returns what it can.
 */
export async function loadTargetKeywords(opts: { roleId: string | null; jobId: string | null }): Promise<TargetKeywords> {
  assertConfigured();
  // The job and the role are independent: fetch them in parallel (one round trip less on slow networks).
  const [jobPart, rolePart] = await Promise.all([loadJobKeywords(opts.jobId), loadRoleKeywords(opts.roleId)]);
  const job = jobPart?.job ?? null;
  const keywords = job ? (jobPart?.skills ?? []) : (rolePart?.skills ?? []);
  return { keywords: dedupe(keywords).slice(0, 30), roleTitle: rolePart?.title ?? null, job };
}

async function loadJobKeywords(jobId: string | null): Promise<{ job: NonNullable<TargetKeywords['job']>; skills: string[] } | null> {
  if (!jobId) return null;
  const { data } = await supabase
    .from('jobs')
    .select('id, title, company_name, required_skills, preferred_skills')
    .eq('id', jobId)
    .maybeSingle();
  const j = data as { id: string; title: string; company_name: string | null; required_skills: string[] | null; preferred_skills: string[] | null } | null;
  if (!j) return null;
  return { job: { id: j.id, title: j.title, company: j.company_name }, skills: jobAtsKeywords(j) };
}

async function loadRoleKeywords(roleId: string | null): Promise<{ title: string; skills: string[] } | null> {
  if (!roleId) return null;
  const { data } = await supabase.from('roles').select('title, role_skills(skill_slug, importance, required)').eq('id', roleId).maybeSingle();
  const r = data as { title: string; role_skills: { skill_slug: string; importance: number | string; required: boolean }[] | null } | null;
  if (!r) return null;
  const sorted = [...(r.role_skills ?? [])].sort((a, b) => Number(b.required) - Number(a.required) || Number(b.importance) - Number(a.importance));
  const slugs = sorted.map((s) => s.skill_slug);
  const names = await loadSkillNames(slugs);
  return { title: r.title, skills: slugs.map((s) => names[s] ?? s.replace(/-/g, ' ')) };
}
