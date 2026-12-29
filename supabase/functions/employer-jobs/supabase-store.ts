// The store backed by a service-role client. Access rules don't apply here, so every query
// names the company or link it is for, and the handler checks who may ask first.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { EmployerJobsStore, LinkRow } from './handler.ts';
import type { Board, Source } from './feeds.ts';


export function supabaseStore(admin: SupabaseClient): EmployerJobsStore {
  const flag = async (key: string) => {
    const { data, error } = await admin.rpc('is_feature_enabled', { flag: key });
    if (error) throw error;
    return data === true;
  };
  const rows = (data: unknown): LinkRow[] =>
    ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: r.id as string,
      org_id: r.org_id as string,
      url: r.url as string,
      pasted_text: (r.pasted_text as string | null) ?? null,
      job_id: (r.job_id as string | null) ?? null,
      submitted_by: (r.submitted_by as string | null) ?? null,
      source_id: (r.source_id as string | null) ?? null,
      company_name: (r.company_name as string | null) ?? null,
    }));

  return {
    async isMember(userId, orgId) {
      if (!(await flag('employer_portal'))) return false;
      const { data, error } = await admin
        .from('org_members')
        .select('org_id, organizations!inner(verified_at)')
        .eq('org_id', orgId)
        .eq('user_id', userId)
        .not('organizations.verified_at', 'is', null)
        .maybeSingle();
      if (error) throw error;
      return data !== null;
    },

    async isAdmin(userId) {
      const { data, error } = await admin.from('admins').select('user_id').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data !== null;
    },

    reviewOn: () => flag('employer_job_review'),

    async findCompany(orgId) {
      const { data, error } = await admin.from('organizations').select('id, name, jobs_need_review, finds_jobs').eq('id', orgId).maybeSingle();
      if (error) throw error;
      return data ? { id: data.id as string, name: data.name as string, jobsNeedReview: data.jobs_need_review !== false, findsJobs: data.finds_jobs === true } : null;
    },

    async claimLinks(orgId, max) {
      const { data, error } = await admin.rpc('claim_job_links', { org: orgId, max_links: max });
      if (error) throw error;
      return rows(data);
    },

    async claimChecks(max) {
      const { data, error } = await admin.rpc('claim_job_link_checks', { max_links: max });
      if (error) throw error;
      return rows(data);
    },

    async countDueChecks() {
      const { data, error } = await admin.rpc('job_checks_due');
      if (error) throw error;
      return Number(data) || 0;
    },

    async countWaiting(orgId) {
      let query = admin.from('employer_job_links').select('id', { count: 'exact', head: true }).in('status', ['waiting', 'processing']);
      if (orgId) query = query.eq('org_id', orgId);
      const { count, error } = await query;
      if (error) throw error;
      return count ?? 0;
    },

    async saveJob(link, job, status) {
      if (link.job_id) {
        // Read again: keep the job's place in review (or its approval), and never bring back one
        // the employer or an admin took down.
        const { data, error } = await admin
          .from('jobs')
          .update(job)
          .eq('id', link.job_id)
          .eq('organization_id', link.org_id)
          .in('status', ['active', 'pending_review'])
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (data) return data.id as string;
      }
      const { data, error } = await admin
        .from('jobs')
        .insert({ ...job, source: 'employer_posted', status, is_public: true, organization_id: link.org_id, submitted_by: link.submitted_by, fingerprint: null })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    },

    async finishLink(linkId, result) {
      const now = new Date().toISOString();
      const patch = 'jobId' in result
        ? { status: 'done', error: null, job_id: result.jobId, processed_at: now, checked_at: now }
        : { status: 'failed', error: result.error, processed_at: now };
      const { error } = await admin.from('employer_job_links').update(patch).eq('id', linkId);
      if (error) throw error;
    },

    async closeJob(jobId) {
      const { error } = await admin.from('jobs').update({ status: 'closed' }).eq('id', jobId).eq('source', 'employer_posted').eq('status', 'active');
      if (error) throw error;
    },

    async claimSources(max) {
      const { data, error } = await admin.rpc('claim_job_sources', { max_sources: max });
      if (error) throw error;
      return ((data ?? []) as Record<string, unknown>[]).map((r): Source => ({
        id: r.id as string,
        company_name: r.company_name as string,
        board: r.board as Board,
        board_token: r.board_token as string,
      }));
    },

    async countDueSources() {
      const { data, error } = await admin.rpc('job_sources_due');
      if (error) throw error;
      return Number(data) || 0;
    },

    async knownItems(sourceId) {
      // One array, so a big company's thousands of jobs aren't cut at the API's row limit.
      const { data, error } = await admin.rpc('found_job_ids', { source: sourceId });
      if (error) throw error;
      return new Set((data ?? []) as string[]);
    },

    async recordFeed(sourceId, read) {
      const { data, error } = await admin.rpc('record_job_feed', {
        source: sourceId,
        seen: read.seen,
        items: read.items,
        complete: read.complete,
        in_feed: read.inFeed,
        india_in_feed: read.indiaInFeed,
      });
      if (error) throw error;
      const row = ((data ?? []) as { added?: number; closed?: number }[])[0];
      return { added: Number(row?.added) || 0, closed: Number(row?.closed) || 0 };
    },

    async recordFeedError(sourceId, reason) {
      const { error } = await admin.rpc('record_job_feed_error', { source: sourceId, err: reason });
      if (error) throw error;
    },

    async queueFound() {
      const { data, error } = await admin.rpc('queue_found_jobs');
      if (error) throw error;
      return Number(data) || 0;
    },
  };
}
