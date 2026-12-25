import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { ExtractedJob } from '../_shared/contracts/job.ts';
import { HttpError } from '../_shared/http.ts';
import { extracted } from '../job-from-screenshot/testing.ts';
import type { PageResult } from './fetch-page.ts';
import { type Company, createHandler, type EmployerJob, type EmployerJobsStore, type LinkError, type LinkRow, CHECKS_PER_RUN, LINKS_PER_RUN } from './handler.ts';

const EMPLOYER = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const STRANGER = '33333333-3333-4333-8333-333333333333';
const ACME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GLOBEX = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NAUKRISWITCH = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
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
    { id: NAUKRISWITCH, name: 'Naukri Switch', jobsNeedReview: false, findsJobs: true },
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
  add(url: string, extra: Partial<Link> = {}): Link {
    const link: Link = { id: crypto.randomUUID(), org_id: ACME, url, pasted_text: null, job_id: null, submitted_by: EMPLOYER, status: 'waiting', ...extra };
    this.links.push(link);
    return link;
  }
}

const LONG = 'You will build dashboards in SQL and Power BI for our sales team. '.repeat(6);
const page = (body: string): PageResult => ({ kind: 'ok', html: `<html><body><main>${body}</main></body></html>`, url: 'https://x' });

function setup(opts: { pages?: Record<string, PageResult | (() => PageResult)>; extract?: (text: string) => ExtractedJob | Promise<ExtractedJob> } = {}) {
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

Deno.test('a job NaukriSwitch found shows under the company it belongs to, marked found', async () => {
  const { store, handler } = setup({ extract: () => extracted({ companyName: 'EPAM Systems' }) });
  store.add('https://careers.epam.com/en/vacancy/1', { org_id: NAUKRISWITCH });
  await call(handler, { action: 'process' }, as(ADMIN));
  const [job] = store.jobs;
  assertEquals(job.company_name, 'EPAM Systems');
  assertEquals(job.found_by_naukriswitch, true);
  assertEquals(job.apply_url, 'https://careers.epam.com/en/vacancy/1');
});

Deno.test('a found posting that names no company takes the name in its link', async () => {
  const { store, handler } = setup({ extract: () => extracted({ companyName: null }) });
  store.add('https://www.google.com/about/careers/applications/jobs/results/1', { org_id: NAUKRISWITCH });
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
