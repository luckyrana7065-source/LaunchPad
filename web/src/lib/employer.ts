import { supabase } from './supabase.ts';

/** A company the signed-in person belongs to. */
export type Company = { id: string; name: string; domain: string; role: 'owner' | 'admin' | 'recruiter'; needsReview: boolean };

export type JobStatus = 'active' | 'pending_review' | 'closed' | 'removed';
export type LinkStatus = 'waiting' | 'processing' | 'done' | 'failed';

/** A job link an employer added, and the job it became. */
export type JobLink = {
  id: string;
  url: string;
  status: LinkStatus;
  error: string | null;
  hasText: boolean;
  createdAt: string;
  processedAt: string | null;
  job: { id: string; title: string; status: JobStatus; location: string | null } | null;
};

/** What the employer sees for a link: one word for where it is. */
export type LinkState = 'waiting' | 'reading' | 'live' | 'in_review' | 'needs_attention' | 'closed';

export function linkState(link: JobLink): LinkState {
  if (link.status === 'processing') return 'reading';
  if (link.status === 'failed') return link.error === 'expired' ? 'closed' : 'needs_attention';
  if (link.status === 'waiting') return 'waiting';
  if (!link.job) return 'needs_attention';
  if (link.job.status === 'active') return 'live';
  if (link.job.status === 'pending_review') return 'in_review';
  return 'closed';
}

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export async function myCompanies(userId: string): Promise<Company[]> {
  const { data, error } = await supabase()
    .from('org_members')
    .select('role, org:organizations(id, name, website_domain, jobs_need_review)')
    .eq('user_id', userId);
  if (error) throw error;
  return (data ?? [])
    .map((row) => {
      const org = one(row.org as unknown as { id: string; name: string; website_domain: string; jobs_need_review: boolean } | null);
      return org ? { id: org.id, name: org.name, domain: org.website_domain, role: row.role as Company['role'], needsReview: org.jobs_need_review } : null;
    })
    .filter((c): c is Company => c !== null);
}

export async function listLinks(orgId: string): Promise<JobLink[]> {
  const { data, error } = await supabase()
    .from('employer_job_links')
    .select('id, url, status, error, pasted_text, created_at, processed_at, job:jobs(id, title, status, location)')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    url: r.url as string,
    status: r.status as LinkStatus,
    error: (r.error as string | null) ?? null,
    hasText: typeof r.pasted_text === 'string' && r.pasted_text.length > 0,
    createdAt: r.created_at as string,
    processedAt: (r.processed_at as string | null) ?? null,
    job: one(r.job as unknown as JobLink['job'] | JobLink['job'][]),
  }));
}

/** The links in a pasted block: one per line (or separated by spaces), https only, each once. */
export function parseLinks(text: string): { links: string[]; rejected: string[] } {
  const links: string[] = [];
  const rejected: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const token = raw.trim().replace(/^<|>$/g, '');
    if (!token) continue;
    const url = /^https?:\/\//i.test(token) ? token : /^[\w-]+(\.[\w-]+)+\//.test(token) ? `https://${token}` : null;
    let ok: string | null = null;
    if (url) {
      try {
        const u = new URL(url.replace(/^http:\/\//i, 'https://'));
        u.hash = '';
        if (u.hostname.includes('.')) ok = u.toString();
      } catch {
        ok = null;
      }
    }
    if (ok) {
      if (!links.includes(ok)) links.push(ok);
    } else {
      rejected.push(token);
    }
  }
  return { links, rejected };
}

export async function addLink(orgId: string, url: string, postingText?: string): Promise<string> {
  const { data, error } = await supabase().rpc('add_job_link', { org: orgId, link: url, posting_text: postingText?.trim() || null });
  if (error) throw error;
  return data as string;
}

export async function retryLink(linkId: string, postingText?: string): Promise<void> {
  const { error } = await supabase().rpc('retry_job_link', { link: linkId, posting_text: postingText?.trim() || null });
  if (error) throw error;
}

/** The position is filled (closed for candidates), or the link is removed altogether. */
export async function closeLink(linkId: string, remove: boolean): Promise<void> {
  const { error } = await supabase().rpc('close_job_link', { link: linkId, remove });
  if (error) throw error;
}

export type PublishRun = { processed: number; published: number; failed: number; remaining: number };

/**
 * "Publish to NaukriSwitch": reads every waiting link of the company, a few at a time, until none
 * is left. Each round reports progress. The hourly schedule does the same for links left over.
 */
export async function publishWaiting(orgId: string, onRound: (sofar: PublishRun) => void, maxRounds = 25): Promise<PublishRun> {
  const total: PublishRun = { processed: 0, published: 0, failed: 0, remaining: 0 };
  for (let round = 0; round < maxRounds; round++) {
    const { data, error } = await supabase().functions.invoke('employer-jobs', { body: { action: 'process', orgId } });
    if (error) throw error;
    const r = data as Partial<PublishRun>;
    total.processed += r.processed ?? 0;
    total.published += r.published ?? 0;
    total.failed += r.failed ?? 0;
    total.remaining = r.remaining ?? 0;
    onRound({ ...total });
    if (!total.remaining || !r.processed) break;
  }
  return total;
}

/** Verifies the company with the email the person signed in with (they proved it just now). */
export async function verifyCompany(companyName: string, website: string): Promise<{ organization_id: string }> {
  const { data, error } = await supabase().functions.invoke('employer-verify-email', {
    body: { action: 'signed_in_email', company_name: companyName, website },
  });
  if (error) throw error;
  return data as { organization_id: string };
}

/** The other way: a code sent to a work email, for accounts that signed in some other way. */
export async function sendCompanyCode(workEmail: string, companyName: string, website: string): Promise<string> {
  const { data, error } = await supabase().functions.invoke('employer-verify-email', {
    body: { action: 'send', work_email: workEmail, company_name: companyName, website },
  });
  if (error) throw error;
  return (data as { challenge_id: string }).challenge_id;
}

export async function checkCompanyCode(challengeId: string, code: string): Promise<{ organization_id: string }> {
  const { data, error } = await supabase().functions.invoke('employer-verify-email', {
    body: { action: 'verify', challenge_id: challengeId, code },
  });
  if (error) throw error;
  return data as { organization_id: string };
}

// ---------------------------------------------------------------------------
// Admin review (only for people in public.admins; the database checks).
// ---------------------------------------------------------------------------
export type PendingJob = {
  id: string;
  title: string;
  location: string | null;
  createdAt: string;
  applyUrl: string | null;
  description: string | null;
  company: { id: string; name: string; domain: string; needsReview: boolean } | null;
};

export async function isAdmin(): Promise<boolean> {
  const { data, error } = await supabase().rpc('is_admin');
  if (error) throw error;
  return data === true;
}

export async function pendingJobs(): Promise<PendingJob[]> {
  const { data, error } = await supabase()
    .from('jobs')
    .select('id, title, location, created_at, apply_url, description_text, org:organizations(id, name, website_domain, jobs_need_review)')
    .eq('source', 'employer_posted')
    .eq('status', 'pending_review')
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((r) => {
    const org = one(r.org as unknown as { id: string; name: string; website_domain: string; jobs_need_review: boolean } | null);
    return {
      id: r.id as string,
      title: r.title as string,
      location: (r.location as string | null) ?? null,
      createdAt: r.created_at as string,
      applyUrl: (r.apply_url as string | null) ?? null,
      description: (r.description_text as string | null) ?? null,
      company: org ? { id: org.id, name: org.name, domain: org.website_domain, needsReview: org.jobs_need_review } : null,
    };
  });
}

export async function reviewJob(jobId: string, approve: boolean): Promise<void> {
  const { error } = await supabase().rpc('review_employer_job', { job: jobId, approve });
  if (error) throw error;
}

export async function trustCompany(orgId: string, trusted: boolean): Promise<void> {
  const { error } = await supabase().rpc('set_company_trusted', { org: orgId, trusted });
  if (error) throw error;
}
