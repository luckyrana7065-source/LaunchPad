import type { Profile } from '@/auth/stage';
import { loadRoles, myGoal } from '@/features/career/api';
import { peekJobDetail } from '@/features/jobs/api';
import type { Role } from '@/features/onboarding/types';
import { runQuery } from '@/lib/query';
import { requireUserId } from '@/lib/session';
import { assertConfigured, supabase } from '@/lib/supabase';
import type { PrefillSource } from './prefill';

/** Reads the data the résumé builder needs from other features' tables. */

/** The user's skills with display names and catalog categories. */
export async function loadUserSkills(): Promise<PrefillSource['skills']> {
  const uid = await requireUserId();
  type Skill = PrefillSource['skills'][number];
  const rows = await runQuery<{ skills: Skill | Skill[] | null }[]>(() =>
    supabase.from('user_skills').select('added_at, skills(name, category)').eq('user_id', uid).order('added_at'),
  );
  return rows.flatMap((row) => row.skills ?? []);
}

export type ProfilePrefill = { source: PrefillSource; targetRoleId: string | null };

/** Everything "Start from my profile" needs, in parallel. */
export async function loadProfilePrefill(profile: Profile | null): Promise<ProfilePrefill> {
  assertConfigured();
  const uid = await requireUserId();
  const columns = 'current_status, education_level, field_of_study, graduation_year, preferred_city';
  const [onboarding, skills, goal] = await Promise.all([
    runQuery<PrefillSource['onboarding']>(() => supabase.from('onboarding_profiles').select(columns).eq('user_id', uid).maybeSingle()),
    loadUserSkills(),
    myGoal.load(),
  ]);
  return {
    targetRoleId: goal.roleId,
    source: {
      profile: profile ? { full_name: profile.full_name, email: profile.email, phone: profile.phone } : null,
      onboarding,
      targetRoleTitle: goal.title,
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
  const [jobPart, role] = await Promise.all([loadJobKeywords(opts.jobId), opts.roleId ? loadRoles().then((roles) => roles.find((r) => r.id === opts.roleId)) : undefined]);
  const keywords = jobPart ? jobPart.skills : role ? roleKeywords(role) : [];
  return { keywords: dedupe(keywords).slice(0, 30), roleTitle: role?.title ?? null, job: jobPart?.job ?? null };
}

type JobRow = { id: string; title: string; company_name: string | null; required_skills: string[] | null; preferred_skills: string[] | null };

async function loadJobKeywords(jobId: string | null): Promise<{ job: NonNullable<TargetKeywords['job']>; skills: string[] } | null> {
  if (!jobId) return null;
  const known = peekJobDetail(jobId)?.job;
  if (known) return { job: { id: known.id, title: known.title, company: known.company_name }, skills: jobAtsKeywords(known) };
  const columns = 'id, title, company_name, required_skills, preferred_skills';
  const j = await runQuery<JobRow | null>(() => supabase.from('jobs').select(columns).eq('id', jobId).maybeSingle());
  return j && { job: { id: j.id, title: j.title, company: j.company_name }, skills: jobAtsKeywords(j) };
}

/** What the role asks for: required skills first, then the ones that matter most. */
function roleKeywords(role: Role): string[] {
  const sorted = [...role.skills].sort((a, b) => Number(b.required) - Number(a.required) || b.importance - a.importance);
  return sorted.map((s) => s.name ?? s.skillSlug.replace(/-/g, ' '));
}
