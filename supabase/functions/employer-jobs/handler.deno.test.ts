import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { ExtractedJob } from '../_shared/contracts/job.ts';
import { HttpError } from '../_shared/http.ts';
import { extracted } from '../job-from-screenshot/testing.ts';
import type { PageResult } from './fetch-page.ts';
import { type Company, createHandler, type EmployerJob, type EmployerJobsStore, type FeedRecord, type FoundItem, type LinkError, type LinkRow, BODIES_AT_ONCE, CHECKS_PER_RUN, LINKS_PER_RUN, NEW_PER_READ, OTHER_PAGES_PER_READ, SOURCES_PER_RUN } from './handler.ts';
import { ASHBY, GREENHOUSE_LIST, greenhouseJob, LEVER, LONG_POST, smartRecruitersJob, smartRecruitersPage } from './feed-samples.ts';
import { fetchJson } from './fetch-feed.ts';
import type { FeedError, GetJson, JsonResult, Source } from './feeds.ts';

const EMPLOYER = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const STRANGER = '33333333-3333-4333-8333-333333333333';
const ACME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GLOBEX = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ASPIROLE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SECRET = 'a-very-long-schedule-secret-0123456789';
const NOW = new Date('2027-01-10T06:00:00Z');

type Link = LinkRow & { status: 'waiting' | 'processing' | 'done' | 'failed'; error?: LinkError };
type Job = EmployerJob & { id: string; status: string; org: string };

class FakeStore implements EmployerJobsStore {
  links: Link[] = [];
  jobs: Job[] = [];
  companies: Company[] = [
    { id: ACME, name: 'Acme Analytics Pvt Ltd', jobsNeedReview: true, findsJobs: false },
    { id: GLOBEX, name: 'Globex', jobsNeedReview: false, findsJobs: false },
    { id: ASPIROLE, name: 'Aspirole', jobsNeedReview: false, findsJobs: true },
  ];
  review = true;
  isMember = (userId: string, orgId: string) => Promise.resolve(userId === EMPLOYER && orgId === ACME);
  isAdmin = (userId: string) => Promise.resolve(userId === ADMIN);
  reviewOn = () => Promise.resolve(this.review);
  findCompany = (id: string) => Promise.resolve(this.companies.find((c) => c.id === id) ?? null);
  claimLinks(orgId: string | null, max: number) {
    const claimed = this.links.filter((l) => l.status === 'waiting' && (!orgId || l.org_id === orgId)).slice(0, max);
    for (const l of claimed) l.status = 'processing';
    return Promise.resolve(claimed.map((l) => ({ ...l })));
  }
  /** Links checked in this round (the database marks them when claimed). */
  checked = new Set<string>();
  private due = () => this.links.filter((l) => l.status === 'done' && !this.checked.has(l.id) && this.jobs.find((j) => j.id === l.job_id)?.status === 'active');
  claimChecks(max: number) {
    const claimed = this.due().slice(0, max);
    for (const l of claimed) this.checked.add(l.id);
    return Promise.resolve(claimed);
  }
  countDueChecks = () => Promise.resolve(this.due().length);
  countWaiting = (orgId: string | null) => Promise.resolve(this.links.filter((l) => ['waiting', 'processing'].includes(l.status) && (!orgId || l.org_id === orgId)).length);
  saveJob(link: LinkRow, job: EmployerJob, status: 'active' | 'pending_review') {
    const existing = this.jobs.find((j) => j.id === link.job_id);
    if (existing) {
      Object.assign(existing, job);
      return Promise.resolve(existing.id);
    }
    const id = crypto.randomUUID();
    this.jobs.push({ ...job, id, status, org: link.org_id });
    return Promise.resolve(id);
  }
  finishLink(id: string, result: { jobId: string } | { error: LinkError }) {
    const l = this.links.find((x) => x.id === id)!;
    if ('jobId' in result) Object.assign(l, { status: 'done', job_id: result.jobId, error: undefined });
    else Object.assign(l, { status: 'failed', error: result.error });
    return Promise.resolve();
  }
  closeJob(id: string) {
    const j = this.jobs.find((x) => x.id === id);
    if (j && j.status === 'active') j.status = 'closed';
    return Promise.resolve();
  }
  // Job boards: the database's rules (due once an hour, India's share, the day's number, closing)
  // are tested against Postgres in supabase/tests/job_boards_test.sql; here they are kept simple.
  sources: (Source & { tried?: boolean })[] = [];
  items = new Map<string, FoundItem[]>();
  reads: { sourceId: string; read: FeedRecord }[] = [];
  feedErrors: { sourceId: string; reason: FeedError }[] = [];
  claimSources(max: number) {
    const due = this.sources.filter((s) => !s.tried).slice(0, max);
    for (const s of due) s.tried = true;
    return Promise.resolve(due.map(({ id, company_name, board, board_token }) => ({ id, company_name, board, board_token })));
  }
  countDueSources = () => Promise.resolve(this.sources.filter((s) => !s.tried).length);
  knownItems = (id: string) => Promise.resolve(new Set((this.items.get(id) ?? []).map((i) => i.external_id)));
  recordFeed(sourceId: string, read: FeedRecord) {
    this.reads.push({ sourceId, read });
    this.items.set(sourceId, [...(this.items.get(sourceId) ?? []), ...read.items]);
    return Promise.resolve({ added: read.items.length, closed: 0 });
  }
  recordFeedError(sourceId: string, reason: FeedError) {
    this.feedErrors.push({ sourceId, reason });
    return Promise.resolve();
  }
  private queuedUrls = new Set<string>();
  queueFound() {
    let queued = 0;
    for (const [sourceId, items] of this.items) {
      const company = this.sources.find((s) => s.id === sourceId)!.company_name;
      for (const item of items.filter((i) => !this.queuedUrls.has(i.url))) {
        this.queuedUrls.add(item.url);
        this.add(item.url, { org_id: ASPIROLE, pasted_text: item.posting_text, submitted_by: null, source_id: sourceId, company_name: company });
        queued++;
      }
    }
    return Promise.resolve(queued);
  }
  add(url: string, extra: Partial<Link> = {}): Link {
    const link: Link = { id: crypto.randomUUID(), org_id: ACME, url, pasted_text: null, job_id: null, submitted_by: EMPLOYER, source_id: null, company_name: null, status: 'waiting', ...extra };
    this.links.push(link);
    return link;
  }
}

const LONG = 'You will build dashboards in SQL and Power BI for our sales team. '.repeat(6);
const page = (body: string): PageResult => ({ kind: 'ok', html: `<html><body><main>${body}</main></body></html>`, url: 'https://x' });

function setup(opts: { pages?: Record<string, PageResult | (() => PageResult)>; feeds?: Record<string, unknown>; getJson?: GetJson; extract?: (text: string) => ExtractedJob | Promise<ExtractedJob> } = {}) {
  const store = new FakeStore();
  const read: string[] = [];
  const fetched: string[] = [];
  const handler = createHandler({
    authenticate: (req) => {
      const who = req.headers.get('Authorization')?.replace('Bearer ', '');
      if (!who) return Promise.reject(new HttpError(401, 'unauthorized'));
      return Promise.resolve(who);
    },
    cronSecret: SECRET,
    store,
    fetchPage: (url) => {
      fetched.push(url);
      const answer = opts.pages?.[url];
      return Promise.resolve((typeof answer === 'function' ? answer() : answer) ?? page(`<h1>Data Analyst</h1><p>${LONG}</p>`));
    },
    // A board's feed: the sample answer for its link, else "no such company".
    getJson: (url) => {
      fetched.push(url);
      if (opts.getJson) return opts.getJson(url);
      const answer = opts.feeds?.[url];
      if (answer === undefined) return Promise.resolve({ kind: 'error', reason: 'not_found' });
      return Promise.resolve(answer && typeof answer === 'object' && 'kind' in answer ? (answer as JsonResult) : { kind: 'ok', data: answer });
    },
    extract: async (text) => {
      read.push(text);
      return opts.extract ? await opts.extract(text) : extracted({ companyName: 'Someone Else', applyUrl: 'https://evil.example/apply' });
    },
    now: () => NOW,
    log: () => {},
  });
  return { store, handler, read, fetched };
}

const call = async (handler: (r: Request) => Promise<Response>, body: unknown, headers: Record<string, string> = {}) => {
  const res = await handler(new Request('http://localhost/employer-jobs', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json() };
};
const as = (user: string) => ({ Authorization: `Bearer ${user}` });

Deno.test('an employer publishes their own company\'s links, with their company\'s name and their own link to apply', async () => {
  const { store, handler, read } = setup();
  const link = store.add('https://careers.acme.in/jobs/7');
  store.add('https://globex.example/jobs/1', { org_id: GLOBEX });
  const res = await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(res.status, 200);
  assertEquals(res.json, { processed: 1, published: 1, failed: 0, remaining: 0, closed: 0 });
  assertEquals(read.length, 1);
  const [job] = store.jobs;
  assertEquals(job.company_name, 'Acme Analytics Pvt Ltd');
  assertEquals(job.apply_url, 'https://careers.acme.in/jobs/7');
  assertEquals(job.status, 'pending_review');
  assertEquals(link.status, 'done');
  // Globex's link waits for Globex.
  assertEquals(store.links[1].status, 'waiting');
});

Deno.test('a job Aspirole found shows under the company it belongs to, marked found', async () => {
  const { store, handler } = setup({ extract: () => extracted({ companyName: 'EPAM Systems' }) });
  store.add('https://careers.epam.com/en/vacancy/1', { org_id: ASPIROLE });
  await call(handler, { action: 'process' }, as(ADMIN));
  const [job] = store.jobs;
  assertEquals(job.company_name, 'EPAM Systems');
  assertEquals(job.found_by_naukriswitch, true);
  assertEquals(job.apply_url, 'https://careers.epam.com/en/vacancy/1');
});

Deno.test('a found posting that names no company takes the name in its link', async () => {
  const { store, handler } = setup({ extract: () => extracted({ companyName: null }) });
  store.add('https://www.google.com/about/careers/applications/jobs/results/1', { org_id: ASPIROLE });
  await call(handler, { action: 'process' }, as(ADMIN));
  assertEquals(store.jobs[0].company_name, 'Google');
});

Deno.test('an employer\'s own job is never marked found', async () => {
  const { store, handler } = setup();
  store.add('https://careers.acme.in/jobs/7');
  await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(store.jobs[0].found_by_naukriswitch, false);
});

Deno.test('a trusted company, or review switched off, goes live at once', async () => {
  const { store, handler } = setup();
  store.add('https://globex.example/jobs/1', { org_id: GLOBEX });
  await call(handler, { action: 'process' }, as(ADMIN));
  assertEquals(store.jobs[0].status, 'active');

  const second = setup();
  second.store.review = false;
  second.store.add('https://careers.acme.in/jobs/7');
  await call(second.handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(second.store.jobs[0].status, 'active');
});

Deno.test('only members, admins and the schedule may run it', async () => {
  const { store, handler } = setup();
  store.add('https://careers.acme.in/jobs/7');
  assertEquals((await call(handler, { action: 'process', orgId: ACME }, as(STRANGER))).status, 403);
  assertEquals((await call(handler, { action: 'process', orgId: GLOBEX }, as(EMPLOYER))).status, 403);
  assertEquals((await call(handler, { action: 'process' }, as(EMPLOYER))).status, 403);
  assertEquals((await call(handler, { action: 'check' }, as(EMPLOYER))).status, 403);
  assertEquals((await call(handler, { action: 'process', orgId: ACME })).status, 401);
  assertEquals((await call(handler, { action: 'process' }, { 'x-cron-secret': 'wrong' })).status, 401);
  assertEquals((await call(handler, { action: 'process', orgId: 'x; drop' }, as(EMPLOYER))).status, 400);
  assertEquals((await call(handler, { action: 'delete' }, as(ADMIN))).status, 400);
  assertEquals(store.jobs.length, 0);
  const scheduled = await call(handler, { action: 'process' }, { 'x-cron-secret': SECRET });
  assertEquals(scheduled.json.published, 1);
});

Deno.test('the posting text the employer gave is read instead of the page', async () => {
  const { store, handler, read, fetched } = setup();
  store.add('https://www.linkedin.com/jobs/view/1', { pasted_text: 'Hiring a data analyst in Pune. SQL, Excel.' });
  const blocked = store.add('https://www.linkedin.com/jobs/view/2');
  await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(fetched, []);
  assertEquals(read, ['Hiring a data analyst in Pune. SQL, Excel.']);
  assertEquals(blocked.status, 'failed');
  assertEquals(blocked.error, 'blocked');
});

Deno.test('the posting\'s structured data is read, and an expired posting is not published', async () => {
  const posting = (validThrough: string) => ({
    kind: 'ok' as const,
    url: 'https://x',
    html: `<script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title: 'Data Analyst', validThrough, description: LONG })}</script><body>Loading…</body>`,
  });
  const { store, handler, read } = setup({ pages: { 'https://a.in/1': posting('2027-03-01'), 'https://a.in/2': posting('2027-01-01') } });
  store.add('https://a.in/1');
  const old = store.add('https://a.in/2');
  await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assert(read[0].startsWith('Job title: Data Analyst'));
  assertEquals(store.jobs[0].deadline, '2027-03-01');
  assertEquals(old.error, 'expired');
  assertEquals(read.length, 1);
});

Deno.test('each failure is named, so the employer knows what to do', async () => {
  const { store, handler } = setup({
    pages: {
      'https://a.in/gone': { kind: 'error', reason: 'gone' },
      'https://a.in/big': { kind: 'error', reason: 'too_large' },
      'https://a.in/app': page('<div id="root"></div>'),
      'https://a.in/meme': page(`<p>${LONG}</p>`),
      'https://a.in/busy': page(`<p>${LONG} busy</p>`),
    },
    extract: (text) => {
      if (text.includes('busy')) throw new HttpError(502, 'ai_unavailable');
      if (text.includes('meme') || text.length < 0) return extracted({ isJobPosting: false });
      return extracted({ isJobPosting: !text.includes('dashboards') });
    },
  });
  const links = ['gone', 'big', 'app', 'meme', 'busy'].map((p) => store.add(`https://a.in/${p}`));
  const res = await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(res.json.failed, 5);
  assertEquals(links.map((l) => l.error), ['unreachable', 'too_large', 'blocked', 'not_a_job_posting', 'ai_unavailable']);
  assertEquals(store.jobs.length, 0);
});

Deno.test('a run reads a few links and says how many are left', async () => {
  const { store, handler } = setup();
  for (let i = 0; i < LINKS_PER_RUN + 2; i++) store.add(`https://a.in/${i}`);
  const first = await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(first.json.processed, LINKS_PER_RUN);
  assertEquals(first.json.remaining, 2);
  const second = await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(second.json.remaining, 0);
  assertEquals(store.jobs.length, LINKS_PER_RUN + 2);
});

Deno.test('the daily check closes live jobs whose page is gone or expired, and nothing else', async () => {
  const pages: Record<string, PageResult> = {};
  const { store, handler } = setup({ pages });
  store.review = false;
  for (const p of ['gone', 'down', 'expired', 'fine']) store.add(`https://a.in/${p}`);
  await call(handler, { action: 'process' }, as(ADMIN));
  assertEquals(store.jobs.filter((j) => j.status === 'active').length, 4);
  // A day later.
  Object.assign(pages, {
    'https://a.in/gone': { kind: 'error', reason: 'gone' },
    'https://a.in/down': { kind: 'error', reason: 'unreachable' },
    'https://a.in/expired': { kind: 'ok', url: 'x', html: `<script type="application/ld+json">{"@type":"JobPosting","validThrough":"2027-01-01"}</script>` },
  });
  const res = await call(handler, { action: 'check' }, { 'x-cron-secret': SECRET });
  assertEquals(res.json.closed, 2);
  assertEquals(store.jobs.map((j) => j.status), ['closed', 'active', 'closed', 'active']);
});

// ---- The daily check (05:00 IST) ---------------------------------------------------------------

async function liveJobs(urls: string[], pages: Record<string, PageResult | (() => PageResult)>, extra: Partial<Link> = {}) {
  const ctx = setup({ pages });
  ctx.store.review = false;
  for (const u of urls) ctx.store.add(u, extra);
  while ((await call(ctx.handler, { action: 'process' }, as(ADMIN))).json.remaining > 0);
  assertEquals(ctx.store.jobs.filter((j) => j.status === 'active').length, urls.length);
  ctx.store.checked.clear();
  return ctx;
}
const check = (handler: (r: Request) => Promise<Response>) => call(handler, { action: 'check' }, { 'x-cron-secret': SECRET });
const said = (text: string): PageResult => page(`<main><h1>Data Analyst</h1><p>${text}</p></main>`);

Deno.test('check: a page that says the job is closed, in the usual words, closes it', async () => {
  const pages: Record<string, PageResult> = {};
  const { store, handler } = await liveJobs(['https://a.in/filled', 'https://a.in/notaccepting', 'https://a.in/open'], pages);
  Object.assign(pages, {
    'https://a.in/filled': said('Sorry, this position has been filled.'),
    'https://a.in/notaccepting': said('This job is no longer accepting applications. See our other openings.'),
    'https://a.in/open': said(LONG),
  });
  const res = await check(handler);
  assertEquals(res.json.closed, 2);
  assertEquals(store.jobs.map((j) => j.status), ['closed', 'closed', 'active']);
});

Deno.test('check: live posting data wins over closed-sounding words elsewhere on the page', async () => {
  const pages: Record<string, PageResult> = {};
  const { store, handler } = await liveJobs(['https://a.in/live'], pages);
  pages['https://a.in/live'] = page(
    `<script type="application/ld+json">{"@type":"JobPosting","title":"Data Analyst","validThrough":"2027-12-31"}</script><main>Other roles: this position has been filled.</main>`,
  );
  assertEquals((await check(handler)).json.closed, 0);
  assertEquals(store.jobs[0].status, 'active');
});

Deno.test('check: a link that now lands on the careers home closes the job', async () => {
  const pages: Record<string, PageResult> = {};
  const { store, handler } = await liveJobs(['https://acme.in/careers/data-analyst-123', 'https://acme.in/careers/still-here'], pages);
  pages['https://acme.in/careers/data-analyst-123'] = { kind: 'ok', url: 'https://acme.in/careers', html: `<main>${LONG}</main>` };
  pages['https://acme.in/careers/still-here'] = { kind: 'ok', url: 'https://acme.in/careers/still-here', html: `<main>${LONG}</main>` };
  assertEquals((await check(handler)).json.closed, 1);
  assertEquals(store.jobs.map((j) => j.status), ['closed', 'active']);
});

Deno.test('check: closed only when a second look agrees (a passing error page keeps it open)', async () => {
  let looks = 0;
  let checking = false;
  const flaky = (): PageResult => (checking && ++looks === 1 ? { kind: 'error', reason: 'gone' } : page(`<main>${LONG}</main>`));
  const { store, handler } = await liveJobs(['https://a.in/flaky'], { 'https://a.in/flaky': flaky });
  checking = true;
  assertEquals((await check(handler)).json.closed, 0);
  assertEquals(looks, 2);
  assertEquals(store.jobs[0].status, 'active');
});

Deno.test('check: a site that blocks reading closes only when its page is gone', async () => {
  const pages: Record<string, PageResult> = {};
  const urls = ['https://www.linkedin.com/jobs/view/1', 'https://www.linkedin.com/jobs/view/2'];
  const { store, handler } = await liveJobs(urls, pages, { pasted_text: `Data Analyst at Acme. ${LONG}` });
  pages[urls[0]] = said('Sign in. No longer accepting applications.');
  pages[urls[1]] = { kind: 'error', reason: 'gone' };
  assertEquals((await check(handler)).json.closed, 1);
  assertEquals(store.jobs.map((j) => j.status), ['active', 'closed']);
});

Deno.test('check: down or blocked pages stay open; remaining counts jobs still due this round', async () => {
  const pages: Record<string, PageResult> = {};
  const urls = Array.from({ length: CHECKS_PER_RUN + 5 }, (_, i) => `https://a.in/j${i}`);
  const { store, handler } = await liveJobs(urls, pages);
  pages[urls[0]] = { kind: 'error', reason: 'unreachable' };
  pages[urls[1]] = { kind: 'error', reason: 'blocked' };
  const first = await check(handler);
  assertEquals([first.json.closed, first.json.remaining], [0, 5]);
  const second = await check(handler);
  assertEquals(second.json.remaining, 0);
  assertEquals(store.jobs.every((j) => j.status === 'active'), true);
});

// ---- Job boards (docs/job-boards.md) ------------------------------------------------------------
// Integration: the real feed readers and the real job reading, from a board's answer to a job on the
// Jobs page. Only the boards' answers, the AI and the database are stand-ins.

const STRIPE = { id: 'src-stripe', company_name: 'Stripe', board: 'greenhouse' as const, board_token: 'stripe' };
const CRED = { id: 'src-cred', company_name: 'CRED', board: 'lever' as const, board_token: 'cred' };
const NOTION = { id: 'src-notion', company_name: 'Notion', board: 'ashby' as const, board_token: 'notion' };
const VISA = { id: 'src-visa', company_name: 'Visa', board: 'smartrecruiters' as const, board_token: 'Visa' };
const GONE = { id: 'src-gone', company_name: 'Gone Ltd', board: 'lever' as const, board_token: 'gone-ltd' };
const SR = 'https://api.smartrecruiters.com/v1/companies/Visa/postings';
const SR_LIST = `${SR}?country=in&limit=100&offset=0`;
const GH = 'https://boards-api.greenhouse.io/v1/boards/stripe/jobs';
// Stripe's list, and the pages of its jobs (7003 is too old to be read).
const STRIPE_BOARD = { [GH]: GREENHOUSE_LIST, [`${GH}/7001`]: greenhouseJob(7001), [`${GH}/7002`]: greenhouseJob(7002), [`${GH}/7004`]: greenhouseJob(7004) };
const BOARDS = {
  ...STRIPE_BOARD,
  'https://api.lever.co/v0/postings/cred?mode=json': LEVER,
  'https://api.ashbyhq.com/posting-api/job-board/notion?includeCompensation=true': ASHBY,
  [SR_LIST]: smartRecruitersPage(['744001', '744002'], 2),
  // 744002's own page can't be read: it is seen, but not recorded until it can be.
  [`${SR}/744001`]: smartRecruitersJob('744001'),
};
const schedule = { 'x-cron-secret': SECRET };

Deno.test('discover: only the schedule and admins read the boards', async () => {
  const { handler, store } = setup({ feeds: BOARDS });
  store.sources = [{ ...STRIPE }];
  assertEquals((await call(handler, { action: 'discover' }, as(EMPLOYER))).status, 403);
  assertEquals((await call(handler, { action: 'discover' })).status, 401);
  assertEquals((await call(handler, { action: 'discover' }, { 'x-cron-secret': 'wrong-secret-wrong-secret-wrong-secret' })).status, 401);
  assertEquals((await call(handler, { action: 'discover' }, as(ADMIN))).status, 200);
  assertEquals((await call(handler, { action: 'discover' }, schedule)).status, 200);
});

Deno.test('discover: every board due is read; each job seen is noted, and new ones from the last 30 days are recorded with their text', async () => {
  const { handler, store } = setup({ feeds: BOARDS });
  store.sources = [{ ...STRIPE }, { ...CRED }, { ...NOTION }, { ...VISA }];
  const res = await call(handler, { action: 'discover' }, schedule);
  assertEquals(res.status, 200);
  assertEquals(res.json, { sources: 4, read: 4, failed: 0, found: 7, queued: 7, closed: 0, remaining: 0 });

  const stripe = store.reads.find((r) => r.sourceId === STRIPE.id)!.read;
  assertEquals(stripe.seen, ['7002', '7001', '7004', '7003'], 'every job in the feed is seen, the old and the unreadable too');
  // 7003 was posted in November; 7004 says only "Apply now". The job in India (7001) is read
  // before the newer one in New York (7002): India's jobs come first.
  assertEquals(stripe.items.map((i) => i.external_id), ['7001', '7002']);
  assertEquals([stripe.inFeed, stripe.indiaInFeed, stripe.complete], [4, 3, true]);
  const analyst = stripe.items.find((i) => i.external_id === '7001')!;
  assert(analyst.in_india);
  assertEquals(analyst.url, 'https://stripe.com/jobs/listing/data-analyst/7001');
  assert(analyst.posting_text.startsWith('Job title: Data Analyst\nCompany: Stripe\nLocation: Bengaluru, India;'), analyst.posting_text);
  assert(analyst.posting_text.includes('About the role'));

  assertEquals(store.reads.find((r) => r.sourceId === VISA.id)!.read.items.map((i) => i.external_id), ['744001']);
  assertEquals(store.reads.find((r) => r.sourceId === VISA.id)!.read.seen, ['744001', '744002']);
  const notion = store.reads.find((r) => r.sourceId === NOTION.id)!.read.items;
  assert(notion.find((i) => i.external_id === '5f0c-ashby-1')!.posting_text.includes('Compensation: ₹18L – ₹24L'));
});

Deno.test('discover: a job already recorded is not read again, and its job page is not fetched again', async () => {
  const { handler, store, fetched } = setup({ feeds: BOARDS });
  store.sources = [{ ...VISA }];
  await call(handler, { action: 'discover' }, schedule);
  store.sources[0].tried = false;
  fetched.length = 0;
  const again = await call(handler, { action: 'discover' }, schedule);
  assertEquals(again.json.found, 0);
  assertEquals(fetched, [SR_LIST, `${SR}/744002`], 'only the list, and the page that could not be read before');
});

Deno.test(`discover: at most ${NEW_PER_READ} new jobs a board a read, the newest; the rest come next hour`, async () => {
  const ids = Array.from({ length: 100 }, (_, i) => `p${String(i).padStart(3, '0')}`);
  const feeds: Record<string, unknown> = { [SR_LIST]: smartRecruitersPage(ids, 100) };
  for (const id of ids) feeds[`${SR}/${id}`] = smartRecruitersJob(id);
  const { handler, store } = setup({ feeds });
  store.sources = [{ ...VISA }];
  const res = await call(handler, { action: 'discover' }, schedule);
  assertEquals(res.json.found, NEW_PER_READ);
  const recorded = store.reads[0].read.items.map((i) => i.external_id).sort();
  assertEquals(recorded, ids.slice(0, NEW_PER_READ), 'the newest first');
  assertEquals(store.reads[0].read.seen.length, 100);
});

Deno.test('discover: a big board\'s jobs in India come first, then remote ones, then the newest', async () => {
  // 50 new jobs: 45 in London, the newest; 3 remote; 2 in Pune, the oldest.
  const job = (i: number, place: string, country: string, workplaceType: string) => ({
    id: `job-${i}`, text: `Engineer ${i}`, hostedUrl: `https://jobs.lever.co/cred/job-${i}`, createdAt: Date.parse('2027-01-09T00:00:00Z') - i * 3_600_000,
    categories: { location: place }, country, workplaceType, descriptionPlain: LONG_POST,
  });
  const feed = [
    ...Array.from({ length: 45 }, (_, i) => job(i, 'London', 'GB', 'onsite')),
    ...[45, 46, 47].map((i) => job(i, 'Remote', 'US', 'remote')),
    ...[48, 49].map((i) => job(i, 'Pune', 'IN', 'onsite')),
  ];
  const { handler, store } = setup({ feeds: { 'https://api.lever.co/v0/postings/cred?mode=json': feed } });
  store.sources = [{ ...CRED }];
  await call(handler, { action: 'discover' }, schedule);
  const recorded = store.reads[0].read.items.map((i) => i.external_id);
  assertEquals(recorded.length, NEW_PER_READ);
  assertEquals(recorded.slice(0, 5), ['job-48', 'job-49', 'job-45', 'job-46', 'job-47'], 'India first, then remote, newest first in each');
  assertEquals(recorded.slice(5), Array.from({ length: NEW_PER_READ - 5 }, (_, i) => `job-${i}`), 'then the newest');
});

Deno.test('discover: a board with no such company, or one that is down, is noted; the others are still read', async () => {
  const { handler, store } = setup({ feeds: { ...BOARDS, 'https://api.ashbyhq.com/posting-api/job-board/notion?includeCompensation=true': { kind: 'error', reason: 'unreachable' } } });
  store.sources = [{ ...GONE }, { ...NOTION }, { ...STRIPE }];
  const res = await call(handler, { action: 'discover' }, schedule);
  assertEquals([res.json.read, res.json.failed], [1, 2]);
  assertEquals(store.feedErrors, [{ sourceId: GONE.id, reason: 'not_found' }, { sourceId: NOTION.id, reason: 'unreachable' }]);
  assertEquals(store.reads.map((r) => r.sourceId), [STRIPE.id]);
});

Deno.test('discover: a board that is busy at first (429), and a job page briefly down (503), are still read, through the real fetcher', async () => {
  // Greenhouse's own answers, through fetchJson: the list says "too many requests" once, as it does
  // when many reads come from one address, and one job's page is down once.
  const asked: Record<string, number> = {};
  const fetcher = ((link: string) => {
    asked[link] = (asked[link] ?? 0) + 1;
    if (link === GH && asked[link] === 1) return Promise.resolve(new Response('{"status":429}', { status: 429, headers: { 'retry-after': '1' } }));
    if (link === `${GH}/7002` && asked[link] === 1) return Promise.resolve(new Response('down', { status: 503 }));
    const body = (STRIPE_BOARD as Record<string, unknown>)[link];
    if (body === undefined) return Promise.resolve(new Response('{"status":404}', { status: 404 }));
    return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
  }) as typeof fetch;
  const waited: number[] = [];
  const { handler, store } = setup({ getJson: (url) => fetchJson(url, fetcher, (ms) => (waited.push(ms), Promise.resolve())) });
  store.sources = [{ ...STRIPE }];
  const res = await call(handler, { action: 'discover' }, schedule);
  // As in a read with no trouble (above): 7001 and 7002 (7003 is too old, 7004 too short).
  assertEquals([res.json.read, res.json.failed, res.json.found], [1, 0, 2]);
  assertEquals(store.feedErrors, [], 'no failed read is noted');
  assertEquals(store.reads[0].read.items.map((i) => i.external_id), ['7001', '7002'], 'the job whose page was down once is recorded too');
  assertEquals([asked[GH], asked[`${GH}/7002`]], [2, 2]);
  assertEquals(waited.sort(), [1_000, 1_000], 'the wait the board asked for, and the first wait for the page');
});

Deno.test('discover: on a board whose list has no texts (Greenhouse), every new job in India has its page read, and at most 5 others a read, 2 pages at a time', async () => {
  const BIG = { id: 'src-big', company_name: 'BigCo', board: 'greenhouse' as const, board_token: 'bigco' };
  const base = 'https://boards-api.greenhouse.io/v1/boards/bigco/jobs';
  const day = (n: number) => new Date(Date.parse('2027-01-09T12:00:00Z') - n * 3_600_000).toISOString();
  const job = (id: number, place: string, n: number) => ({ id, title: `Engineer ${id}`, absolute_url: `https://bigco.example/jobs/${id}`, location: { name: place }, updated_at: day(n), first_published: day(n) });
  // 3 jobs in India (the oldest of all), 2 remote ones, 30 in New York (the newest).
  const list = {
    jobs: [
      ...[8001, 8002, 8003].map((id, i) => job(id, 'Bengaluru, India', 60 + i)),
      ...[8201, 8202].map((id, i) => job(id, 'Remote - US', 50 + i)),
      ...Array.from({ length: 30 }, (_, i) => job(8101 + i, 'New York, NY', i)),
    ],
  };
  const pagesAsked: string[] = [];
  let open = 0;
  let mostOpen = 0;
  const getJson: GetJson = async (url) => {
    if (url === base) return { kind: 'ok', data: list };
    pagesAsked.push(url);
    open++;
    mostOpen = Math.max(mostOpen, open);
    await new Promise((done) => setTimeout(done, 1));
    open--;
    const id = Number(url.split('/').pop());
    return { kind: 'ok', data: { ...list.jobs.find((j) => j.id === id), content: `&lt;p&gt;${LONG_POST}&lt;/p&gt;` } };
  };
  const { handler, store } = setup({ getJson });
  store.sources = [{ ...BIG }];

  await call(handler, { action: 'discover' }, schedule);
  const first = store.reads[0].read.items.map((i) => i.external_id);
  assertEquals(first, ['8001', '8002', '8003', '8201', '8202', '8101', '8102', '8103'], 'India\'s three, then 5 others: the remote ones, then the newest');
  assertEquals(pagesAsked.length, 3 + OTHER_PAGES_PER_READ, 'pages asked for jobs that were not taken');
  assertEquals(mostOpen, BODIES_AT_ONCE);
  assertEquals(store.reads[0].read.inFeed, 35, 'every job is still seen (for closing)');

  // The next read takes the next 5, newest first.
  store.sources[0].tried = false;
  await call(handler, { action: 'discover' }, schedule);
  assertEquals(store.reads[1].read.items.map((i) => i.external_id), ['8104', '8105', '8106', '8107', '8108']);
  assertEquals(pagesAsked.length, 3 + 2 * OTHER_PAGES_PER_READ);
});

Deno.test('discover: a run reads a few boards and says how many are still due', async () => {
  const { handler, store } = setup({ feeds: BOARDS });
  store.sources = Array.from({ length: SOURCES_PER_RUN + 5 }, (_, i) => ({ ...STRIPE, id: `s${i}`, board_token: `co${i}` }));
  const res = await call(handler, { action: 'discover' }, schedule);
  assertEquals([res.json.sources, res.json.remaining], [SOURCES_PER_RUN, 5]);
});

Deno.test('a job found on a board goes live under the company on the list, with its own page to apply on', async () => {
  const seen: string[] = [];
  const { handler, store } = setup({
    feeds: STRIPE_BOARD,
    // The reader names whichever company it likes; the list's name wins.
    extract: (text) => {
      seen.push(text);
      return extracted({ companyName: text.includes('Account Executive') ? null : 'Someone Else', applyUrl: 'https://evil.example/apply' });
    },
  });
  store.sources = [{ ...STRIPE }];
  // Even with Aspirole's own jobs waiting for review, a board's job goes live: the board is the company's.
  store.companies.find((c) => c.id === ASPIROLE)!.jobsNeedReview = true;
  const byHand = store.add('https://careers.epam.com/job/1', { org_id: ASPIROLE, pasted_text: LONG, submitted_by: ADMIN });

  await call(handler, { action: 'discover' }, schedule);
  const res = await call(handler, { action: 'process' }, schedule);
  assertEquals(res.json.published, 3);

  const found = store.jobs.filter((j) => store.links.find((l) => l.job_id === j.id)?.source_id === STRIPE.id);
  assertEquals(found.map((j) => j.company_name), ['Stripe', 'Stripe']);
  assertEquals(found.map((j) => j.apply_url).sort(), ['https://stripe.com/jobs/listing/account-executive/7002', 'https://stripe.com/jobs/listing/data-analyst/7001']);
  assert(found.every((j) => j.found_by_naukriswitch && j.status === 'active' && j.org === ASPIROLE));
  assert(seen.some((t) => t.startsWith('Job title: Data Analyst\nCompany: Stripe\n')), 'the reader got the labelled text');
  const handJob = store.jobs.find((j) => j.id === store.links.find((l) => l.id === byHand.id)!.job_id)!;
  assertEquals(handJob.status, 'pending_review', 'a job added by hand still waits for review');
});

// ---- The description is the post's own text -------------------------------------------------------
// On 2027-01-01 a job found on InMobi's board showed "placeholder" as its description: the reading model
// had skipped copying the long post. The reader no longer depends on that copy where it has the post.

Deno.test('a job found on a board shows the board’s own post as its description, whatever the reader copies', async () => {
  const { handler, store } = setup({ feeds: STRIPE_BOARD, extract: () => extracted({ descriptionText: 'placeholder' }) });
  store.sources = [{ ...STRIPE }];
  await call(handler, { action: 'discover' }, schedule);
  const res = await call(handler, { action: 'process' }, schedule);
  assertEquals(res.json.published, 2);
  const found = store.jobs.filter((j) => store.links.find((l) => l.job_id === j.id)?.source_id === STRIPE.id);
  assertEquals(found.length, 2);
  for (const job of found) {
    // The board's text, as the link keeps it: the reader's labelled lines, a blank line, the post.
    const [head, ...rest] = store.links.find((l) => l.job_id === job.id)!.pasted_text!.split('\n\n');
    assert(head.startsWith('Job title: '), head);
    const post = rest.join('\n\n');
    assert(post.length > 150, 'the sample post is a real one');
    assertEquals(job.description_text, post);
  }
});

Deno.test('an employer’s page: the reader’s copy is kept when it is the post, the page’s text when it isn’t', async () => {
  // The reader copies the post, leaving out the page's heading: kept as it is.
  const faithful = setup({ extract: () => extracted({ descriptionText: LONG.trim() }) });
  faithful.store.add('https://careers.acme.in/jobs/7');
  await call(faithful.handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(faithful.store.jobs[0].description_text, LONG.trim());

  // The reader writes a stand-in: the page's text, as the reader got it, is the description.
  const standIn = setup({ extract: () => extracted({ descriptionText: 'placeholder' }) });
  standIn.store.add('https://careers.acme.in/jobs/8');
  await call(standIn.handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(standIn.read.length, 1);
  assertEquals(standIn.store.jobs[0].description_text, standIn.read[0]);
  assert(standIn.read[0].startsWith('Data Analyst\nYou will build dashboards'), standIn.read[0]);
});

Deno.test('text an employer pasted is the description when the reader’s copy isn’t it', async () => {
  const { handler, store } = setup({ extract: () => extracted({ descriptionText: '[Job description]' }) });
  store.add('https://www.linkedin.com/jobs/view/1', { pasted_text: 'Hiring a data analyst in Pune. SQL, Excel.' });
  await call(handler, { action: 'process', orgId: ACME }, as(EMPLOYER));
  assertEquals(store.jobs[0].description_text, 'Hiring a data analyst in Pune. SQL, Excel.');
});
