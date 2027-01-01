// Unit tests: reading each job board's feed, where a job is, and the text the job reader gets.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { ASHBY, GREENHOUSE, GREENHOUSE_LIST, greenhouseJob, LEVER, smartRecruitersJob, smartRecruitersPage } from './feed-samples.ts';
import { fetchJson, MAX_FEED_BYTES, MAX_RETRY_AFTER_MS, RETRY_WAITS_MS, retryAfterMs } from './fetch-feed.ts';
import { feedUrl, type FeedError, type GetJson, postUrl, inIndia, isRemote, type JsonResult, MAX_TEXT_CHARS, parseFeed, placesLine, postingBody, postingText, readBody, readFeed, type Source } from './feeds.ts';
import { postingText as pagePostingText } from './page.ts';

const source = (board: Source['board'], token: string, company = 'Acme'): Source => ({ id: 's1', company_name: company, board, board_token: token });
const answers = (map: Record<string, unknown>): { getJson: GetJson; asked: string[] } => {
  const asked: string[] = [];
  return {
    asked,
    getJson: (url) => {
      asked.push(url);
      const a = map[url];
      if (a === undefined) return Promise.resolve({ kind: 'error', reason: 'not_found' });
      return Promise.resolve(a && typeof a === 'object' && 'kind' in a ? (a as JsonResult) : { kind: 'ok', data: a });
    },
  };
};

// ---- Where a job is -----------------------------------------------------------------------------

Deno.test('in India: Indian cities and states, "India", or the country code IN', () => {
  for (const place of ['Bengaluru, India', 'Bangalore', 'Gurugram, Haryana', 'Remote - India', 'Navi Mumbai', 'Hyderabad', 'Kochi, Kerala', 'NCR']) {
    assert(inIndia([place]), place);
  }
  assert(inIndia(['Singapore'], ['IN']), 'country code IN');
  assert(inIndia([null], ['in']), 'lower-case country code');
  assert(inIndia(['Hyderabad'], ['India']), 'country written out');
});

Deno.test('not in India: Indiana, Indianapolis, other countries, and "Remote" alone', () => {
  for (const place of ['Indianapolis, IN', 'Indiana', 'New York, NY', 'London', 'Remote', 'APAC', 'Singapore']) {
    assert(!inIndia([place], ['US']), place);
  }
  assert(!inIndia([], []), 'nothing known');
});

Deno.test('remote: said in the place, or flagged by the board', () => {
  assert(isRemote(['Remote - India']));
  assert(isRemote(['Anywhere']));
  assert(isRemote(['Pune'], true));
  assert(!isRemote(['Pune', 'Hybrid']));
});

Deno.test('places: each once, in one line, at most 300 characters', () => {
  assertEquals(placesLine(['Bengaluru', ' bengaluru ', null, 'Remote']), 'Bengaluru; Remote');
  assertEquals(placesLine([null, '']), null);
  // A board's empty region: "bangalore, , India".
  assertEquals(placesLine(['bangalore, , India', ', Pune, ']), 'bangalore, India; Pune');
  assertEquals(placesLine(['x'.repeat(400)])?.length, 300);
});

Deno.test('the job reader gets labelled lines first, then the post, at most 20,000 characters', () => {
  const text = postingText({ title: 'Data Analyst', location: 'Pune, India', remote: true }, 'Stripe', 'The post.');
  assertEquals(text, 'Job title: Data Analyst\nCompany: Stripe\nLocation: Pune, India\nWork mode: Remote\n\nThe post.');
  assertEquals(postingText({ title: 'T', location: null, remote: false }, 'C', 'x'.repeat(30_000)).length, MAX_TEXT_CHARS);
});

// ---- Each board ---------------------------------------------------------------------------------

Deno.test('board links: each board\'s own API host, the token encoded, Lever in Europe on its own host', () => {
  assertEquals(feedUrl(source('greenhouse', 'stripe')), 'https://boards-api.greenhouse.io/v1/boards/stripe/jobs');
  assertEquals(feedUrl(source('lever', 'cred')), 'https://api.lever.co/v0/postings/cred?mode=json');
  assertEquals(feedUrl(source('lever_eu', 'cred')), 'https://api.eu.lever.co/v0/postings/cred?mode=json');
  assertEquals(feedUrl(source('ashby', 'notion')), 'https://api.ashbyhq.com/posting-api/job-board/notion?includeCompensation=true');
  // SmartRecruiters: the company's jobs in India only.
  assertEquals(feedUrl(source('smartrecruiters', 'Visa'), 2), 'https://api.smartrecruiters.com/v1/companies/Visa/postings?country=in&limit=100&offset=200');
  assertEquals(feedUrl(source('greenhouse', 'a b/c')), 'https://boards-api.greenhouse.io/v1/boards/a%20b%2Fc/jobs');
  assertEquals(postUrl(source('greenhouse', 'stripe'), '7001'), 'https://boards-api.greenhouse.io/v1/boards/stripe/jobs/7001');
  assertEquals(postUrl(source('smartrecruiters', 'Visa'), '74/1'), 'https://api.smartrecruiters.com/v1/companies/Visa/postings/74%2F1');
  assertEquals(postUrl(source('lever', 'cred'), 'x'), null, 'Lever and Ashby give the post in the list');
});

Deno.test('Greenhouse: each job with its link, places, first published date and readable text', () => {
  const jobs = parseFeed(source('greenhouse', 'stripe'), GREENHOUSE)!;
  const analyst = jobs.find((j) => j.external_id === '7001')!;
  assertEquals(analyst.url, 'https://stripe.com/jobs/listing/data-analyst/7001');
  assertEquals(analyst.location, 'Bengaluru, India; Bengaluru; Bengaluru, Karnataka, India');
  assert(analyst.in_india && !analyst.remote);
  assertEquals(analyst.posted_at, '2027-01-08T14:00:00.000Z');
  const text = analyst.body!()!;
  assert(text.startsWith('About the role\n'), text);
  assert(text.includes('• SQL') && !text.includes('&lt;'), 'escaped HTML not turned into text');
  const ae = jobs.find((j) => j.external_id === '7002')!;
  assert(!ae.in_india);
  assertEquals(ae.posted_at, '2027-01-09T17:00:00.000Z', 'no first published date: the last update');
  assertEquals(jobs.find((j) => j.external_id === '7004')!.body!(), null, 'a post too short to read');
});

Deno.test('Greenhouse as read: the list without posts; a new job\'s post read from its own page', async () => {
  const src = source('greenhouse', 'stripe');
  const jobs = parseFeed(src, GREENHOUSE_LIST)!;
  assertEquals(jobs.map((j) => j.external_id).sort(), ['7001', '7002', '7003', '7004']);
  assert(jobs.every((j) => j.body === null), 'no post in the list');
  const analyst = jobs.find((j) => j.external_id === '7001')!;
  assert(analyst.in_india);
  const { getJson, asked } = answers({ [postUrl(src, '7001')!]: greenhouseJob(7001), [postUrl(src, '7004')!]: greenhouseJob(7004) });
  const text = await readBody(src, analyst, getJson);
  assertEquals(asked, ['https://boards-api.greenhouse.io/v1/boards/stripe/jobs/7001']);
  assert(text!.startsWith('About the role\n') && text!.includes('• SQL'), String(text));
  assertEquals(await readBody(src, jobs.find((j) => j.external_id === '7004')!, getJson), null, 'a post too short to read');
  assertEquals(await readBody(src, jobs.find((j) => j.external_id === '7002')!, getJson), null, 'a job page that is gone');
});

Deno.test('Lever: India from the country code, remote from the workplace type, a job without a link left out', () => {
  const jobs = parseFeed(source('lever', 'cred'), LEVER)!;
  assertEquals(jobs.map((j) => j.external_id), ['a1b2c3d4-0001', 'a1b2c3d4-0002']);
  const [analyst, staff] = jobs;
  assert(analyst.in_india && !analyst.remote);
  assertEquals(analyst.url, 'https://jobs.lever.co/cred/a1b2c3d4-0001');
  assertEquals(analyst.posted_at, '2027-01-09T08:00:00.000Z');
  const text = analyst.body!()!;
  assert(text.includes('What you will do\n• Own the growth dashboards') && text.endsWith('We value ownership.'));
  assert(!staff.in_india && staff.remote);
  assertEquals(staff.location, 'Remote; Singapore');
});

Deno.test('Ashby: unlisted jobs left out, India from the address, the pay in the text, remote from the workplace type', () => {
  const jobs = parseFeed(source('ashby', 'notion'), ASHBY)!;
  assertEquals(jobs.map((j) => j.external_id), ['5f0c-ashby-1', '5f0c-ashby-3']);
  const [csm, se] = jobs;
  assert(csm.in_india);
  assert(csm.location!.startsWith('Hyderabad; Pune; Hyderabad, Telangana, India'), csm.location!);
  assert(csm.body!()!.endsWith('Compensation: ₹18L – ₹24L'));
  assert(!se.in_india && se.remote);
  assert(se.body!()!.startsWith('You will build'), 'HTML description read as text');
  // Ashby marks hybrid jobs isRemote too; the workplace type wins.
  const hybrid = parseFeed(source('ashby', 'x'), { jobs: [{ ...ASHBY.jobs[2], isRemote: true, workplaceType: 'Hybrid' }] })!;
  assert(!hybrid[0].remote, 'a hybrid job counted as remote');
});

Deno.test('SmartRecruiters: the list has no text; each job\'s text is read from its own page', async () => {
  const src = source('smartrecruiters', 'Visa', 'Visa');
  const jobs = parseFeed(src, smartRecruitersPage(['744001'], 1))!;
  assertEquals(jobs.length, 1);
  const [job] = jobs;
  assertEquals(job.url, 'https://jobs.smartrecruiters.com/Visa/744001');
  assertEquals(job.location, 'Bangalore, KA, IN');
  assert(job.in_india && job.body === null);
  const { getJson, asked } = answers({ 'https://api.smartrecruiters.com/v1/companies/Visa/postings/744001': smartRecruitersJob('744001') });
  const body = await readBody(src, job, getJson);
  assertEquals(asked, ['https://api.smartrecruiters.com/v1/companies/Visa/postings/744001']);
  assert(body!.startsWith('Job Description\nYou will build'), body!);
  assert(body!.includes('Qualifications\n• 3+ years of Java') && body!.includes('Company Description\nVisa is a world leader'));
});

Deno.test('a board\'s text is not read again: the other boards give it in the list', async () => {
  const { getJson, asked } = answers({});
  const entry = parseFeed(source('lever', 'cred'), LEVER)![0];
  assertEquals(await readBody(source('lever', 'cred'), entry, getJson), entry.body!());
  assertEquals(await readBody(source('lever', 'cred'), { ...entry, body: null }, getJson), null, 'no page to read it from');
  assertEquals(asked, []);
});

Deno.test('an answer that isn\'t the board\'s usual one is not read as an empty board', () => {
  assertEquals(parseFeed(source('greenhouse', 'x'), { error: 'nope' }), null);
  assertEquals(parseFeed(source('lever', 'x'), { ok: false }), null);
  assertEquals(parseFeed(source('ashby', 'x'), []), null);
  assertEquals(parseFeed(source('smartrecruiters', 'x'), { totalFound: 0 }), null);
  assertEquals(parseFeed(source('greenhouse', 'x'), { jobs: [] }), [], 'a company with no open jobs');
});

// ---- Reading a whole board ----------------------------------------------------------------------

Deno.test('a whole board, newest first', async () => {
  const { getJson } = answers({ [feedUrl(source('greenhouse', 'stripe'))]: GREENHOUSE });
  const read = await readFeed(source('greenhouse', 'stripe'), getJson);
  assert(read.kind === 'ok' && read.complete);
  assertEquals(read.jobs.map((j) => j.external_id), ['7002', '7001', '7004', '7003']);
});

Deno.test('SmartRecruiters is read page by page, to the last', async () => {
  const src = source('smartrecruiters', 'Visa');
  const first = Array.from({ length: 100 }, (_, i) => `p${i}`);
  const { getJson, asked } = answers({ [feedUrl(src, 0)]: smartRecruitersPage(first, 130), [feedUrl(src, 1)]: smartRecruitersPage(['q1', 'q2'], 130) });
  const read = await readFeed(src, getJson);
  assert(read.kind === 'ok');
  assertEquals(read.jobs.length, 102);
  assert(read.complete, 'every page read');
  assertEquals(asked.length, 2);
});

Deno.test('a board cut short is read, but marked incomplete (so none of its jobs close)', async () => {
  const src = source('smartrecruiters', 'Visa');
  const first = Array.from({ length: 100 }, (_, i) => `p${i}`);
  const { getJson } = answers({ [feedUrl(src, 0)]: smartRecruitersPage(first, 250), [feedUrl(src, 1)]: { kind: 'error', reason: 'unreachable' } });
  const read = await readFeed(src, getJson);
  assert(read.kind === 'ok' && !read.complete);
  assertEquals(read.jobs.length, 100);
});

Deno.test('a board with no such company, or one that can\'t be read, says so', async () => {
  const { getJson } = answers({ [feedUrl(source('ashby', 'broken'))]: { surprise: true } });
  assertEquals(await readFeed(source('lever', 'nobody'), getJson), { kind: 'error', reason: 'not_found' });
  assertEquals(await readFeed(source('ashby', 'broken'), getJson), { kind: 'error', reason: 'bad_response' });
  assertEquals(await readFeed(source('smartrecruiters', 'nobody'), getJson), { kind: 'error', reason: 'not_found' });
});

// ---- The fetch ----------------------------------------------------------------------------------

const respond = (body: BodyInit | null, init: ResponseInit = {}) => () => Promise.resolve(new Response(body, init));
const json = { headers: { 'content-type': 'application/json; charset=utf-8' } };

Deno.test('fetch: only the boards\' API hosts, over https', async () => {
  let called = 0;
  const fetcher = (() => {
    called++;
    return Promise.resolve(new Response('{}', json));
  }) as typeof fetch;
  assertEquals(await fetchJson('https://evil.example/x', fetcher), { kind: 'error', reason: 'bad_response' });
  assertEquals(await fetchJson('http://api.lever.co/v0/postings/x', fetcher), { kind: 'error', reason: 'bad_response' });
  assertEquals(await fetchJson('not a link', fetcher), { kind: 'error', reason: 'bad_response' });
  assertEquals(called, 0);
  assertEquals(await fetchJson('https://api.lever.co/v0/postings/x?mode=json', fetcher), { kind: 'ok', data: {} });
});

Deno.test('fetch: says who is reading, as AspiroleBot with a page about it', async () => {
  let sent: Headers | undefined;
  const fetcher = ((_url: string, init?: RequestInit) => {
    sent = new Headers(init?.headers);
    return Promise.resolve(new Response('{}', json));
  }) as typeof fetch;
  await fetchJson('https://api.lever.co/v0/postings/x?mode=json', fetcher);
  assertEquals(sent?.get('user-agent'), 'Mozilla/5.0 (compatible; AspiroleBot/1.0; +https://naukriswitch.com/bot)');
  assertEquals(sent?.get('accept'), 'application/json');
});

// Stands in for the wait between tries, and notes how long each would be.
const waits = () => {
  const asked: number[] = [];
  return { asked, wait: (ms: number) => (asked.push(ms), Promise.resolve()) };
};
const noWait = () => Promise.resolve();

Deno.test('fetch: no such board, a board that is down, HTML instead of JSON, broken JSON, too big', async () => {
  const url = 'https://boards-api.greenhouse.io/v1/boards/x/jobs';
  assertEquals(await fetchJson(url, respond('{"status":404}', { status: 404 }) as typeof fetch), { kind: 'error', reason: 'not_found' });
  // Still down after the tries again (below): unreachable.
  assertEquals(await fetchJson(url, respond('oops', { status: 503 }) as typeof fetch, noWait), { kind: 'error', reason: 'unreachable' });
  assertEquals(await fetchJson(url, respond('<html></html>', { headers: { 'content-type': 'text/html' } }) as typeof fetch), { kind: 'error', reason: 'bad_response' });
  assertEquals(await fetchJson(url, respond('{"jobs": [', json) as typeof fetch), { kind: 'error', reason: 'bad_response' });
  assertEquals(await fetchJson(url, respond('{}', { headers: { ...json.headers, 'content-length': String(MAX_FEED_BYTES + 1) } }) as typeof fetch), { kind: 'error', reason: 'bad_response' });
  assertEquals(await fetchJson(url, (() => Promise.reject(new TypeError('network'))) as typeof fetch, noWait), { kind: 'error', reason: 'unreachable' });
  assertEquals(await fetchJson(url, respond(JSON.stringify(GREENHOUSE), json) as typeof fetch), { kind: 'ok', data: GREENHOUSE });
});

/** Answers in turn, then the last one again; counts the requests. */
const inTurn = (...answers: (() => Promise<Response>)[]) => {
  let n = 0;
  const fetcher = (() => answers[Math.min(n++, answers.length - 1)]()) as typeof fetch;
  return { fetcher, count: () => n };
};
const busy = (headers: Record<string, string> = {}) => () => Promise.resolve(new Response('{"status":429}', { status: 429, headers }));
const ok = () => Promise.resolve(new Response(JSON.stringify(GREENHOUSE), json));

Deno.test('fetch: a board that says it is busy (429) is asked again, and read', async () => {
  const url = 'https://boards-api.greenhouse.io/v1/boards/mixpanel/jobs';
  const once = inTurn(busy(), ok);
  const w = waits();
  assertEquals(await fetchJson(url, once.fetcher, w.wait), { kind: 'ok', data: GREENHOUSE });
  assertEquals([once.count(), w.asked], [2, [RETRY_WAITS_MS[0]]]);

  const twice = inTurn(busy(), busy(), ok);
  const w2 = waits();
  assertEquals(await fetchJson(url, twice.fetcher, w2.wait), { kind: 'ok', data: GREENHOUSE });
  assertEquals([twice.count(), w2.asked], [3, RETRY_WAITS_MS]);
});

Deno.test('fetch: still busy after the tries again: "busy", after three requests in all', async () => {
  const always = inTurn(busy());
  const w = waits();
  // "busy" since migration 20270114000002 (before it, "unreachable"), so a failed read says why.
  assertEquals(await fetchJson('https://boards-api.greenhouse.io/v1/boards/x/jobs', always.fetcher, w.wait), { kind: 'error', reason: 'busy' });
  assertEquals([always.count(), w.asked], [RETRY_WAITS_MS.length + 1, RETRY_WAITS_MS]);
});

Deno.test('fetch: "busy" only when the last answer was 429; down at the end is "unreachable"', async () => {
  const url = 'https://boards-api.greenhouse.io/v1/boards/x/jobs';
  const down = () => Promise.resolve(new Response('down', { status: 503 }));
  assertEquals(await fetchJson(url, inTurn(busy(), busy(), down).fetcher, noWait), { kind: 'error', reason: 'unreachable' });
  assertEquals(await fetchJson(url, inTurn(down, down, busy()).fetcher, noWait), { kind: 'error', reason: 'busy' });
  assertEquals(await fetchJson(url, inTurn(busy(), () => Promise.reject(new TypeError('reset'))).fetcher, noWait), { kind: 'error', reason: 'unreachable' });
});

Deno.test('fetch: the wait a busy board asks for (Retry-After) is kept, up to 5 seconds', async () => {
  const url = 'https://boards-api.greenhouse.io/v1/boards/x/jobs';
  const w = waits();
  await fetchJson(url, inTurn(busy({ 'retry-after': '2' }), busy({ 'retry-after': '120' }), ok).fetcher, w.wait);
  assertEquals(w.asked, [2_000, MAX_RETRY_AFTER_MS]);

  const now = Date.parse('2027-01-14T10:00:00Z');
  assertEquals(retryAfterMs('3', now), 3_000);
  assertEquals(retryAfterMs('Thu, 14 Jan 2027 10:00:04 GMT', now), 4_000);
  assertEquals(retryAfterMs('Thu, 14 Jan 2027 09:59:00 GMT', now), 0, 'a time already past: ask again at once');
  assertEquals(retryAfterMs('soon', now), null);
  assertEquals(retryAfterMs(null, now), null);
});

Deno.test('fetch: a board briefly down (500, 502, 503, 504) or a dropped connection is asked again', async () => {
  const url = 'https://api.lever.co/v0/postings/cred?mode=json';
  for (const status of [500, 502, 503, 504]) {
    const t = inTurn(() => Promise.resolve(new Response('down', { status })), ok);
    assertEquals(await fetchJson(url, t.fetcher, noWait), { kind: 'ok', data: GREENHOUSE }, `status ${status}`);
    assertEquals(t.count(), 2, `status ${status}`);
  }
  const dropped = inTurn(() => Promise.reject(new TypeError('connection reset')), ok);
  assertEquals(await fetchJson(url, dropped.fetcher, noWait), { kind: 'ok', data: GREENHOUSE });
  assertEquals(dropped.count(), 2);
});

Deno.test('fetch: no second try for an answer that won\'t change (404, 403, a redirect, bad JSON) or a timeout', async () => {
  const url = 'https://api.ashbyhq.com/posting-api/job-board/x';
  const cases: [() => Promise<Response>, FeedError][] = [
    [() => Promise.resolve(new Response('gone', { status: 404 })), 'not_found'],
    [() => Promise.resolve(new Response('no', { status: 403 })), 'unreachable'],
    [() => Promise.resolve(new Response(null, { status: 302, headers: { location: 'https://evil.example/' } })), 'unreachable'],
    [() => Promise.resolve(new Response('{"jobs": [', json)), 'bad_response'],
    [() => Promise.reject(new DOMException('took too long', 'TimeoutError')), 'unreachable'],
  ];
  for (const [answer, reason] of cases) {
    const t = inTurn(answer, ok);
    const w = waits();
    assertEquals(await fetchJson(url, t.fetcher, w.wait), { kind: 'error', reason }, reason);
    assertEquals([t.count(), w.asked.length], [1, 0], reason);
  }
});

Deno.test('fetch: a redirect is not followed', async () => {
  const fetcher = ((_: string, init?: RequestInit) => {
    assertEquals(init?.redirect, 'manual');
    return Promise.resolve(new Response(null, { status: 302, headers: { location: 'https://evil.example/' } }));
  }) as typeof fetch;
  assertEquals(await fetchJson('https://api.ashbyhq.com/posting-api/job-board/x', fetcher), { kind: 'error', reason: 'unreachable' });
});

Deno.test('postingBody: the post alone, without the labelled lines the reader puts first', () => {
  const post = 'InMobi (Corporate)\nInMobi Group is a global technology company.\nWhat you will do\n• Own the roadmap.';
  assertEquals(postingBody(postingText({ title: 'Product Manager- Ad Supply Platform', location: 'Bengaluru', remote: true }, 'InMobi', post)), post);
  assertEquals(postingBody(postingText({ title: 'T', location: null, remote: false }, 'C', `  ${post}\n`)), post);
  // A page's posting data has more labelled lines (pay, experience, skills); the post still comes alone.
  const page = pagePostingText({ title: 'Data Analyst', hiringOrganization: { name: 'Acme' }, baseSalary: { currency: 'INR', value: { minValue: 500000, maxValue: 800000, unitText: 'YEAR' } }, skills: ['SQL'], description: '<p>Build dashboards.</p><ul><li>SQL</li></ul>' });
  assert(page.startsWith('Job title: Data Analyst\n'), page);
  assertEquals(postingBody(page), 'Build dashboards.\n• SQL');
});

Deno.test('postingBody: text an employer pasted comes back as it is, blank lines and all', () => {
  assertEquals(postingBody('Hiring a data analyst in Pune. SQL, Excel.'), 'Hiring a data analyst in Pune. SQL, Excel.');
  const pasted = 'We are hiring!\nData Analyst, Pune\n\nJob title: Data Analyst\nApply by 30 Jan.';
  assertEquals(postingBody(pasted), pasted);
  // A first paragraph that merely starts with a label isn't the reader's lines.
  const note = 'Note: we reply to everyone.\nThanks for reading the whole post, it matters to us\n\nThe role.';
  assertEquals(postingBody(note), note.trim());
});
