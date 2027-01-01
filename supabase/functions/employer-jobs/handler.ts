// POST { action: "process", orgId }  An employer publishes their company's waiting links.
// POST { action: "process" }         An admin (or the hourly schedule) publishes every company's.
// POST { action: "check" }           The daily check (05:00 IST, Supabase Cron) or an admin: closes live
//                                    jobs whose page is gone, closed or expired.
//   → { processed, published, failed, remaining, closed }   (check: remaining = jobs still due today)
// POST { action: "discover" }        The schedule (every 10 minutes) or an admin: reads the job boards of
//                                    companies not read in the last hour (docs/job-boards.md), records
//                                    their new jobs and queues the newest for "process".
//   → { sources, read, failed, found, queued, closed, remaining }   (remaining = companies still due)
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
import { withPostText } from '../job-from-screenshot/transcript.ts';
import type { PageResult } from './fetch-page.ts';
import { MIN_POSTING_CHARS, needsPostingText, pagePosting, pageSaysClosed, postingDeadline, postingExpired, redirectedAway } from './page.ts';
import { companyFromUrl } from './company.ts';
import { type FeedEntry, type FeedError, type GetJson, postingBody, postingText, readBody, readFeed, type Source } from './feeds.ts';

/** Links read per request, and at the same time: an AI reading takes 5-15 seconds. */
export const LINKS_PER_RUN = 6;
export const AT_ONCE = 3;
/** Live jobs a check call reads, and at the same time (a page takes up to 12 seconds). */
export const CHECKS_PER_RUN = 40;
export const CHECKS_AT_ONCE = 8;
/**
 * Job boards a discover request reads, one after another: a board answers in 1-5 seconds, and the
 * biggest take 150-280 MB to read (OpenAI's feed is 15 MB), so a function holds one at a time.
 */
export const SOURCES_PER_RUN = 10;
/**
 * New jobs taken from one board in one read: those in India first, then remote ones, then the rest,
 * newest first in each (as they are queued). The rest come in the next hourly reads.
 */
export const NEW_PER_READ = 40;
/**
 * For a board that lists jobs without their text (Greenhouse; SmartRecruiters, whose list is India's
 * jobs only), each job's own page is one more request. New jobs in India are all read (up to
 * NEW_PER_READ); those elsewhere, at most OTHER_PAGES_PER_READ a read: the queue lets at most a
 * quarter of the jobs listed come from outside India (of 300 a day), so 40 a board an hour asked
 * Greenhouse for thousands of pages an hour that would never be listed, and it said "too many
 * requests". The rest come in later reads. Pages are read BODIES_AT_ONCE at a time.
 */
export const OTHER_PAGES_PER_READ = 5;
export const BODIES_AT_ONCE = 2;
/** Only jobs posted in the last 30 days are new. */
export const FRESH_DAYS = 30;

export type LinkError = 'unreachable' | 'blocked' | 'not_a_job_posting' | 'expired' | 'too_large' | 'ai_unavailable' | 'internal_error';

export type LinkRow = {
  id: string;
  org_id: string;
  url: string;
  pasted_text: string | null;
  job_id: string | null;
  submitted_by: string | null;
  /** Set on a job found on a company's job board: the board, and the company's name. */
  source_id: string | null;
  company_name: string | null;
};

/** A job found on a board, as recorded: the feed's own details and the reader's text. */
export type FoundItem = Omit<FeedEntry, 'body'> & { posting_text: string };
export type FeedRecord = { seen: string[]; items: FoundItem[]; complete: boolean; inFeed: number; indiaInFeed: number };

/** findsJobs: Aspirole's own account, which adds jobs it found at other companies. */
export type Company = { id: string; name: string; jobsNeedReview: boolean; findsJobs: boolean };

export type EmployerJob = NormalizedJob & { apply_url: string; found_by_naukriswitch: boolean };

export interface EmployerJobsStore {
  /** True when the person is a member of this verified company and the portal is on. */
  isMember(userId: string, orgId: string): Promise<boolean>;
  isAdmin(userId: string): Promise<boolean>;
  /** The employer_job_review flag: new jobs from companies that aren't trusted wait for approval. */
  reviewOn(): Promise<boolean>;
  findCompany(orgId: string): Promise<Company | null>;
  claimLinks(orgId: string | null, max: number): Promise<LinkRow[]>;
  claimChecks(max: number): Promise<LinkRow[]>;
  /** Live jobs not checked yet in today's round (from 05:00 IST). */
  countDueChecks(): Promise<number>;
  countWaiting(orgId: string | null): Promise<number>;
  /** Makes the link's job, or updates it when the link already has one. Returns its id. */
  saveJob(link: LinkRow, job: EmployerJob, status: 'active' | 'pending_review'): Promise<string>;
  finishLink(linkId: string, result: { jobId: string } | { error: LinkError }): Promise<void>;
  closeJob(jobId: string): Promise<void>;
  /** Up to `max` companies not read in the last hour, marked as being read. */
  claimSources(max: number): Promise<Source[]>;
  countDueSources(): Promise<number>;
  /** The ids of the jobs already recorded for this company. */
  knownItems(sourceId: string): Promise<Set<string>>;
  /** One read of a board: closes jobs gone from two reads in a row (when the read was complete). */
  recordFeed(sourceId: string, read: FeedRecord): Promise<{ added: number; closed: number }>;
  recordFeedError(sourceId: string, reason: FeedError): Promise<void>;
  /** Queues the newest found jobs within the day's number, keeping India's share. Returns how many. */
  queueFound(): Promise<number>;
}

export type Deps = {
  /** The signed-in person's id, or throws HttpError 401. */
  authenticate: (req: Request) => Promise<string>;
  /** The schedule's secret (EMPLOYER_JOBS_CRON_SECRET); without one the schedule can't call. */
  cronSecret?: string;
  store: EmployerJobsStore;
  fetchPage: (url: string) => Promise<PageResult>;
  /** A job board's JSON feed (fetch-feed.ts). */
  getJson: GetJson;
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
        const closed = await checkLive(entry);
        response = json({ processed: 0, published: 0, failed: 0, remaining: await deps.store.countDueChecks(), closed });
      } else if (action === 'discover') {
        if (caller.kind === 'employer') throw new HttpError(403, 'not_admin');
        response = json(await discover(entry));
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
      // The description is the post's own text. A job board's post is the company's, already plain,
      // so it is used as it is; the model's copy of it can be a stand-in ("placeholder" on a long
      // post). From a page or pasted text, the model's copy leaves out what isn't the post, so it is
      // kept when it is the post's own words (transcript.ts).
      const post = postingBody(text);
      const described = link.source_id ? { ...extracted, descriptionText: post } : withPostText(extracted, post);
      const normalized = groundJob(normalizeJob(described, now()));
      const job: EmployerJob = {
        ...normalized,
        // The verified company's own name, and the employer's own link to apply on. A job Aspirole
        // found is the other company's: the name on the list for a job board's job (the board's site,
        // boards.greenhouse.io, is not the company), else the name its posting gives, else its link's.
        company_name: company.findsJobs ? (link.company_name ?? normalized.company_name ?? companyFromUrl(link.url)) : company.name,
        found_by_naukriswitch: company.findsJobs,
        apply_url: link.url,
        deadline: deadline ?? normalized.deadline,
      };
      if (job.deadline && job.deadline < today) return { error: 'expired' };
      // A job from a company's own board, on the owner's list, goes live: the board is the company's.
      const status = !link.source_id && reviewOn && company.jobsNeedReview ? 'pending_review' : 'active';
      return { jobId: await deps.store.saveJob(link, job, status) };
    } catch (err) {
      if (err instanceof HttpError && err.code === 'ai_unavailable') return { error: 'ai_unavailable' };
      console.error(JSON.stringify({ fn: 'employer-jobs', link_error: err instanceof Error ? err.name : typeof err }));
      return { error: 'internal_error' };
    }
  }

  /** Reads the boards of the companies due, records their new jobs and queues the newest. */
  async function discover(entry: Record<string, string | number | boolean | null>) {
    const sources = await deps.store.claimSources(SOURCES_PER_RUN);
    const totals = { read: 0, failed: 0, found: 0, closed: 0 };
    for (const source of sources) {
      try {
        const result = await readSource(source);
        if (result === null) totals.failed++;
        else {
          totals.read++;
          totals.found += result.added;
          totals.closed += result.closed;
        }
      } catch (err) {
        totals.failed++;
        console.error(JSON.stringify({ fn: 'employer-jobs', source_error: err instanceof Error ? err.name : typeof err }));
      }
    }
    const queued = await deps.store.queueFound();
    const remaining = await deps.store.countDueSources();
    Object.assign(entry, { sources: sources.length, ...totals, queued, remaining });
    return { sources: sources.length, ...totals, queued, remaining };
  }

  /** One company's board: null when it couldn't be read. */
  async function readSource(source: Source): Promise<{ added: number; closed: number } | null> {
    const known = await deps.store.knownItems(source.id);
    const feed = await readFeed(source, deps.getJson);
    if (feed.kind === 'error') {
      await deps.store.recordFeedError(source.id, feed.reason);
      return null;
    }
    const since = now().getTime() - FRESH_DAYS * 86_400_000;
    // What's needed is taken from the feed at once (the ids, and the new jobs with their text), so
    // the feed itself can go before any post is fetched.
    const record = {
      seen: feed.jobs.map((j) => j.external_id),
      complete: feed.complete,
      inFeed: feed.jobs.length,
      indiaInFeed: feed.jobs.filter((j) => j.in_india).length,
    };
    let otherPages = 0;
    const fresh: FeedEntry[] = feed.jobs
      .filter((j) => !known.has(j.external_id) && Date.parse(j.posted_at) >= since)
      .sort((x, y) => Number(y.in_india) - Number(x.in_india) || Number(y.remote) - Number(x.remote) || y.posted_at.localeCompare(x.posted_at))
      // In this order, so the pages outside India read are the remote ones first, then the newest.
      .filter((j) => j.in_india || j.body !== null || otherPages++ < OTHER_PAGES_PER_READ)
      .slice(0, NEW_PER_READ)
      .map((j) => {
        const text = j.body ? j.body() : undefined;
        return { ...j, body: text === undefined ? null : () => text };
      });
    feed.jobs = [];
    const items: FoundItem[] = [];
    let next = 0;
    const reader = async () => {
      while (next < fresh.length) {
        const job = fresh[next++];
        const body = await readBody(source, job, deps.getJson);
        if (body) {
          const { external_id, url, title, location, in_india, remote, posted_at } = job;
          items.push({ external_id, url, title, location, in_india, remote, posted_at, posting_text: postingText(job, source.company_name, body) });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(BODIES_AT_ONCE, fresh.length) }, reader));
    return deps.store.recordFeed(source.id, { ...record, items });
  }

  /**
   * Is the job's page still open? Closed only when it plainly isn't: the page is gone (404/410), or
   * says the job is closed or expired, or the link now lands on the careers home. A page that can't
   * be reached right now (down, slow, blocked) stays open. Sites that block reading (the employer
   * pasted the text) close only when the page is gone.
   */
  async function pageClosed(link: LinkRow, today: string): Promise<boolean> {
    const page = await deps.fetchPage(link.url);
    if (page.kind === 'error') return page.reason === 'gone';
    if (link.pasted_text || needsPostingText(link.url)) return false;
    return pageSaysClosed(page.html, today) || redirectedAway(link.url, page.url);
  }

  async function checkLive(entry: Record<string, string | number | boolean | null>): Promise<number> {
    const links = (await deps.store.claimChecks(CHECKS_PER_RUN)).filter((l) => l.job_id);
    const today = indiaToday(now());
    let closed = 0;
    let next = 0;
    async function worker() {
      while (next < links.length) {
        const link = links[next++];
        try {
          // Looked at twice: a page that says "closed" once may be a passing error page.
          if ((await pageClosed(link, today)) && (await pageClosed(link, today))) {
            await deps.store.closeJob(link.job_id!);
            closed++;
          }
        } catch (err) {
          console.error(JSON.stringify({ fn: 'employer-jobs', check_error: err instanceof Error ? err.name : typeof err }));
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(CHECKS_AT_ONCE, links.length) }, worker));
    Object.assign(entry, { checked: links.length, closed });
    return closed;
  }
}

/** Today's date in India (YYYY-MM-DD): deadlines are India dates. */
function indiaToday(at: Date): string {
  return new Date(at.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

function timingSafeEqual(a: string, b: string): boolean {
  const [x, y] = [new TextEncoder().encode(a), new TextEncoder().encode(b)];
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
