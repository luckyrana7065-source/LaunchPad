// POST { action: "process", orgId }  An employer publishes their company's waiting links.
// POST { action: "process" }         An admin (or the hourly schedule) publishes every company's.
// POST { action: "check" }           An admin (or the schedule) closes live jobs whose page is gone.
//   → { processed, published, failed, remaining, closed }
//
// Each link is read once: the posting's text if the employer gave it, else its page (the
// posting's structured data when it has some, else the page's text). The AI job reader turns that
// into a job, the same reader the app uses for pasted postings. The job is public: it waits for
// an admin's approval, unless the company is trusted, then shows on every candidate's Jobs page.
// Apply always opens the employer's own link. A run handles a few links (AI calls take seconds);
// the portal calls again while `remaining` is above 0.
import type { ExtractedJob } from '../_shared/contracts/job.ts';
import { MAX_JOB_TEXT_CHARS } from '../_shared/contracts/ai-api.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { groundJob } from '../job-from-screenshot/ground.ts';
import { type NormalizedJob, normalizeJob } from '../job-from-screenshot/normalize.ts';
import type { PageResult } from './fetch-page.ts';
import { MIN_POSTING_CHARS, needsPostingText, pagePosting, postingDeadline, postingExpired } from './page.ts';

/** Links read per request, and at the same time: an AI reading takes 5-15 seconds. */
export const LINKS_PER_RUN = 6;
export const AT_ONCE = 3;
export const CHECKS_PER_RUN = 20;

export type LinkError = 'unreachable' | 'blocked' | 'not_a_job_posting' | 'expired' | 'too_large' | 'ai_unavailable' | 'internal_error';

export type LinkRow = {
  id: string;
  org_id: string;
  url: string;
  pasted_text: string | null;
  job_id: string | null;
  submitted_by: string | null;
};

export type Company = { id: string; name: string; jobsNeedReview: boolean };

export type EmployerJob = NormalizedJob & { company_name: string; apply_url: string };

export interface EmployerJobsStore {
  /** True when the person is a member of this verified company and the portal is on. */
  isMember(userId: string, orgId: string): Promise<boolean>;
  isAdmin(userId: string): Promise<boolean>;
  /** The employer_job_review flag: new jobs from companies that aren't trusted wait for approval. */
  reviewOn(): Promise<boolean>;
  findCompany(orgId: string): Promise<Company | null>;
  claimLinks(orgId: string | null, max: number): Promise<LinkRow[]>;
  claimChecks(max: number): Promise<LinkRow[]>;
  countWaiting(orgId: string | null): Promise<number>;
  /** Makes the link's job, or updates it when the link already has one. Returns its id. */
  saveJob(link: LinkRow, job: EmployerJob, status: 'active' | 'pending_review'): Promise<string>;
  finishLink(linkId: string, result: { jobId: string } | { error: LinkError }): Promise<void>;
  closeJob(jobId: string): Promise<void>;
}

export type Deps = {
  /** The signed-in person's id, or throws HttpError 401. */
  authenticate: (req: Request) => Promise<string>;
  /** The schedule's secret (EMPLOYER_JOBS_CRON_SECRET); without one the schedule can't call. */
  cronSecret?: string;
  store: EmployerJobsStore;
  fetchPage: (url: string) => Promise<PageResult>;
  /** The AI job reader, on a posting's text. */
  extract: (text: string, today: string, userId: string | null) => Promise<ExtractedJob>;
  now?: () => Date;
  log?: (entry: Record<string, string | number | boolean | null>) => void;
};

type Caller = { kind: 'schedule' } | { kind: 'admin'; userId: string } | { kind: 'employer'; userId: string };

export function createHandler(deps: Deps): (req: Request) => Promise<Response> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? ((e) => console.log(JSON.stringify(e)));

  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'bad_request' }, 405);
    const entry: Record<string, string | number | boolean | null> = { fn: 'employer-jobs', status: 0 };
    let response: Response;
    try {
      const caller = await whoIsCalling(req);
      const body = (await readJsonBody(req, 2048)) as Record<string, unknown> | null;
      const action = body?.action;
      const orgId = typeof body?.orgId === 'string' ? body.orgId : null;
      if (orgId !== null && !/^[0-9a-f-]{36}$/i.test(orgId)) throw new HttpError(400, 'bad_request');
      entry.action = String(action);
      entry.caller = caller.kind;

      if (action === 'process') {
        if (caller.kind === 'employer' && (!orgId || !(await deps.store.isMember(caller.userId, orgId)))) throw new HttpError(403, 'not_a_member');
        response = json(await processLinks(orgId, entry));
      } else if (action === 'check') {
        if (caller.kind === 'employer') throw new HttpError(403, 'not_admin');
        response = json({ processed: 0, published: 0, failed: 0, remaining: 0, closed: await checkLive(entry) });
      } else {
        throw new HttpError(400, 'bad_request');
      }
    } catch (err) {
      response = errorResponse(err);
      if (err instanceof HttpError) entry.error = err.code;
    }
    entry.status = response.status;
    log(entry);
    return response;
  };

  async function whoIsCalling(req: Request): Promise<Caller> {
    const secret = req.headers.get('x-cron-secret');
    if (secret !== null) {
      if (deps.cronSecret && deps.cronSecret.length >= 32 && timingSafeEqual(secret, deps.cronSecret)) return { kind: 'schedule' };
      throw new HttpError(401, 'unauthorized');
    }
    const userId = await deps.authenticate(req);
    return (await deps.store.isAdmin(userId)) ? { kind: 'admin', userId } : { kind: 'employer', userId };
  }

  async function processLinks(orgId: string | null, entry: Record<string, string | number | boolean | null>) {
    const links = await deps.store.claimLinks(orgId, LINKS_PER_RUN);
    const [reviewOn, companies] = await Promise.all([
      deps.store.reviewOn(),
      Promise.all([...new Set(links.map((l) => l.org_id))].map((id) => deps.store.findCompany(id))),
    ]);
    const companyOf = new Map(companies.filter((c): c is Company => c !== null).map((c) => [c.id, c]));
    let published = 0;
    let failed = 0;
    const queue = [...links];
    const worker = async () => {
      for (let link = queue.shift(); link; link = queue.shift()) {
        const result = await readLink(link, companyOf.get(link.org_id) ?? null, reviewOn);
        await deps.store.finishLink(link.id, result);
        if ('jobId' in result) published++;
        else failed++;
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, links.length) }, worker));
    const remaining = await deps.store.countWaiting(orgId);
    Object.assign(entry, { processed: links.length, published, failed, remaining });
    return { processed: links.length, published, failed, remaining, closed: 0 };
  }

  async function readLink(link: LinkRow, company: Company | null, reviewOn: boolean): Promise<{ jobId: string } | { error: LinkError }> {
    try {
      if (!company) return { error: 'internal_error' };
      const today = now().toISOString().slice(0, 10);
      let text = link.pasted_text;
      let deadline: string | null = null;
      if (!text) {
        if (needsPostingText(link.url)) return { error: 'blocked' };
        const page = await deps.fetchPage(link.url);
        if (page.kind === 'error') return { error: page.reason === 'gone' ? 'unreachable' : page.reason };
        const read = pagePosting(page.html);
        if (read.posting && postingExpired(read.posting, today)) return { error: 'expired' };
        if (read.text.length < MIN_POSTING_CHARS) return { error: 'blocked' };
        text = read.text;
        deadline = read.posting ? postingDeadline(read.posting) : null;
      }
      const extracted = await deps.extract(text.slice(0, MAX_JOB_TEXT_CHARS), today, link.submitted_by);
      if (!extracted.isJobPosting) return { error: 'not_a_job_posting' };
      const normalized = groundJob(normalizeJob(extracted, now()));
      const job: EmployerJob = {
        ...normalized,
        // The verified company's own name, and the employer's own link to apply on.
        company_name: company.name,
        apply_url: link.url,
        deadline: deadline ?? normalized.deadline,
      };
      if (job.deadline && job.deadline < today) return { error: 'expired' };
      const status = reviewOn && company.jobsNeedReview ? 'pending_review' : 'active';
      return { jobId: await deps.store.saveJob(link, job, status) };
    } catch (err) {
      if (err instanceof HttpError && err.code === 'ai_unavailable') return { error: 'ai_unavailable' };
      console.error(JSON.stringify({ fn: 'employer-jobs', link_error: err instanceof Error ? err.name : typeof err }));
      return { error: 'internal_error' };
    }
  }

  async function checkLive(entry: Record<string, string | number | boolean | null>): Promise<number> {
    const links = await deps.store.claimChecks(CHECKS_PER_RUN);
    const today = now().toISOString().slice(0, 10);
    let closed = 0;
    for (const link of links) {
      if (!link.job_id) continue;
      const page = await deps.fetchPage(link.url);
      const gone = page.kind === 'error' ? page.reason === 'gone' : (() => {
        const { posting } = pagePosting(page.html);
        return posting !== null && postingExpired(posting, today);
      })();
      if (gone) {
        await deps.store.closeJob(link.job_id);
        closed++;
      }
    }
    Object.assign(entry, { checked: links.length, closed });
    return closed;
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  const [x, y] = [new TextEncoder().encode(a), new TextEncoder().encode(b)];
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
