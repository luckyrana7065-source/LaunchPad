// Store backed by a service-role Supabase client. RLS is bypassed here, so
// every query that touches user data filters by user_id explicitly.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { JobSummary } from '../_shared/contracts/job.ts';
import type { OnboardingFitRow } from '../_shared/contracts/candidate.ts';
import { fitScoreColumn } from './candidate.ts';
import { isSharedRow } from './fingerprint.ts';
import { JOB_SUMMARY_COLUMNS, OPEN_TRACKER_STATUSES, type Store } from './store.ts';

const UNIQUE_VIOLATION = '23505';

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

/** numeric columns can arrive as strings depending on PostgREST settings. */
export function toJobSummary(row: Record<string, unknown>): JobSummary {
  return {
    ...(row as unknown as JobSummary),
    required_skills: strings(row.required_skills),
    preferred_skills: strings(row.preferred_skills),
    experience_min: num(row.experience_min),
    experience_max: num(row.experience_max),
    salary_min: num(row.salary_min),
    salary_max: num(row.salary_max),
    salary_currency: typeof row.salary_currency === 'string' ? row.salary_currency.trim() || null : null,
  };
}

/** How many of a person's latest jobs a new posting is compared with. */
const OWN_JOBS_COMPARED = 60;

/** Skill names from rows that join skills(name). */
function skillNamesOf(rows: unknown[] | null): string[] {
  return (rows ?? []).flatMap((row) => {
    const s = (row as { skills?: unknown }).skills;
    const list = Array.isArray(s) ? s : s ? [s] : [];
    return list.map((x) => (x as { name?: unknown }).name).filter((n): n is string => typeof n === 'string');
  });
}

export function supabaseStore(admin: SupabaseClient): Store {
  return {
    async findOwnJob(userId, fingerprint) {
      const { data, error } = await admin
        .from('jobs')
        .select(JOB_SUMMARY_COLUMNS)
        .eq('fingerprint', fingerprint)
        .eq('submitted_by', userId)
        .neq('source', 'employer_posted')
        .maybeSingle();
      if (error) throw error;
      return data ? toJobSummary(data) : null;
    },

    async listOwnJobs(userId) {
      const { data, error } = await admin
        .from('jobs')
        .select(`${JOB_SUMMARY_COLUMNS}, fingerprint`)
        .eq('submitted_by', userId)
        .neq('source', 'employer_posted')
        .order('created_at', { ascending: false })
        .limit(OWN_JOBS_COMPARED);
      if (error) throw error;
      const own = await Promise.all((data ?? []).map(async (row) => {
        const { fingerprint, ...rest } = row as Record<string, unknown>;
        const job = toJobSummary(rest);
        return (await isSharedRow(job, fingerprint)) ? null : job;
      }));
      return own.filter((j) => j !== null);
    },

    async findLinkedJobByFingerprint(userId, fingerprint) {
      const { data, error } = await admin
        .from('user_jobs')
        .select(`jobs!inner(${JOB_SUMMARY_COLUMNS}, fingerprint, source)`)
        .eq('user_id', userId)
        .eq('jobs.fingerprint', fingerprint)
        .neq('jobs.source', 'employer_posted')
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      const job = (data as { jobs?: unknown } | null)?.jobs;
      const row = Array.isArray(job) ? job[0] : job;
      if (!row || typeof row !== 'object') return null;
      const { fingerprint: _f, source: _s, ...rest } = row as Record<string, unknown>;
      return toJobSummary(rest);
    },

    async refreshOwnJob(userId, jobId, job) {
      const { data, error } = await admin.from('jobs').update(job).eq('id', jobId).eq('submitted_by', userId).select(JOB_SUMMARY_COLUMNS).single();
      if (error) throw error;
      return toJobSummary(data);
    },

    async insertJob(row) {
      const { data, error } = await admin.from('jobs').insert(row).select(JOB_SUMMARY_COLUMNS).single();
      if (error?.code === UNIQUE_VIOLATION) return { kind: 'conflict' };
      if (error) throw error;
      return { kind: 'inserted', job: toJobSummary(data) };
    },

    async findLinkedJob(userId, jobId) {
      return (await this.findLinkedJobs(userId, [jobId]))[0] ?? null;
    },

    async findLinkedJobs(userId, jobIds) {
      const { data, error } = await admin
        .from('user_jobs')
        .select(`jobs!inner(${JOB_SUMMARY_COLUMNS})`)
        .eq('user_id', userId)
        .in('job_id', jobIds);
      if (error) throw error;
      return (data as { jobs?: unknown }[]).flatMap((row) => row.jobs ?? []).map((job) => toJobSummary(job as Record<string, unknown>));
    },

    async saveFits(userId, fits, opts) {
      // Only these columns are written, so an existing link keeps its tracker fields.
      const unlockedAt = opts?.unlock ? { fit_unlocked_at: new Date().toISOString() } : {};
      const { error } = await admin
        .from('user_jobs')
        .upsert(
          fits.map(({ jobId, fit }) => ({ user_id: userId, job_id: jobId, fit_score: fitScoreColumn(fit), fit_breakdown: fit, ...unlockedAt })),
          { onConflict: 'user_id,job_id' },
        );
      if (error) throw error;
    },

    async unlockFit(userId, jobId, linkOpen) {
      const { data, error } = await admin.rpc('unlock_job_fit', { uid: userId, job: jobId, link_open: linkOpen });
      if (error) throw error;
      if (data === 'already' || data === 'unlocked' || data === 'quota' || data === 'not_found') return data;
      throw new Error(`unlock_job_fit answered ${String(data)}`);
    },

    async unlockedJobIds(userId, jobIds) {
      if (!jobIds.length) return new Set<string>();
      const { data, error } = await admin.from('user_jobs').select('job_id').eq('user_id', userId).in('job_id', jobIds).not('fit_unlocked_at', 'is', null);
      if (error) throw error;
      return new Set((data ?? []).map((r) => (r as { job_id: string }).job_id));
    },

    async findResume(userId, resumeId) {
      let query = admin.from('resumes').select('id, content').eq('user_id', userId);
      query = resumeId
        ? query.eq('id', resumeId)
        : query.order('is_primary', { ascending: false }).order('updated_at', { ascending: false });
      const { data, error } = await query.limit(1).maybeSingle();
      if (error) throw error;
      return data ? { id: data.id as string, content: data.content } : null;
    },

    async listTailoredResumes(userId, jobIds) {
      const { data, error } = await admin
        .from('resumes')
        .select('id, content, target_job_id')
        .eq('user_id', userId)
        .in('target_job_id', jobIds)
        .order('updated_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.id as string, content: r.content, jobId: r.target_job_id as string }));
    },

    async listSkillNames(userId) {
      const { data, error } = await admin.from('user_skills').select('skills(name)').eq('user_id', userId);
      if (error) throw error;
      return skillNamesOf(data);
    },

    async listSkillProgress(userId) {
      const [badges, sprints] = await Promise.all([
        admin.from('skill_badges').select('skills(name)').eq('user_id', userId),
        admin.from('skill_sprints').select('skills(name)').eq('user_id', userId).eq('status', 'completed').gte('level', 1),
      ]);
      if (badges.error) throw badges.error;
      if (sprints.error) throw sprints.error;
      const verified = [...new Set(skillNamesOf(badges.data))];
      const proven = new Set(verified.map((n) => n.toLowerCase()));
      return { verified, practised: [...new Set(skillNamesOf(sprints.data))].filter((n) => !proven.has(n.toLowerCase())) };
    },

    async listOpenFitJobs(userId, limit) {
      const { data, error } = await admin
        .from('user_jobs')
        .select(`jobs!inner(${JOB_SUMMARY_COLUMNS})`)
        .eq('user_id', userId)
        .in('tracker_status', [...OPEN_TRACKER_STATUSES])
        .not('fit_unlocked_at', 'is', null)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data as { jobs?: unknown }[]).flatMap((row) => row.jobs ?? []).map((job) => toJobSummary(job as Record<string, unknown>));
    },

    async findOnboarding(userId) {
      const columns = 'education_level, experience_level, preferred_city, open_to_relocate, remote_preferred';
      const read = (cols: string) => admin.from('onboarding_profiles').select(cols).eq('user_id', userId).maybeSingle();
      let { data, error } = await read(`${columns}, experience_months`);
      // Before the experience_months migration: the level alone.
      if (error?.code === '42703') ({ data, error } = await read(columns));
      if (error) throw error;
      return data as OnboardingFitRow | null;
    },

    async consume(userId, feature) {
      const { data, error } = await admin.rpc('consume_ai_quota', { uid: userId, feat: feature });
      if (error) throw error;
      return data === true;
    },

    async refund(userId, feature) {
      const { error } = await admin.rpc('refund_ai_quota', { uid: userId, feat: feature });
      if (error) throw error;
    },
  };
}
