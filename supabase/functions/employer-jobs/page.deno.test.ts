import { assert, assertEquals, assertFalse, assertStringIncludes } from 'jsr:@std/assert@1';
import { fetchPage, MAX_PAGE_BYTES } from './fetch-page.ts';
import { fetchableUrl, findJobPostings, htmlToText, needsPostingText, pagePosting, pageSaysClosed, postingDeadline, postingExpired, postingText, redirectedAway } from './page.ts';

Deno.test('only public https links are fetched', () => {
  for (const ok of ['https://careers.acme.in/jobs/12', 'https://boards.greenhouse.io/acme/jobs/1?gh_src=x', 'https://jobs.lever.co/acme/abc']) {
    assert(fetchableUrl(ok), ok);
  }
  for (const bad of [
    'http://acme.in/jobs',
    'https://localhost/x',
    'https://127.0.0.1/x',
    'https://2130706433/x',
    'https://0x7f000001/x',
    'https://[::1]/x',
    'https://169.254.169.254/latest/meta-data',
    'https://db.supabase.internal/x',
    'https://printer.local/x',
    'https://user:pass@acme.in/x',
    'https://acme.in:8443/x',
    'https://intranet/x',
    'javascript:alert(1)',
    'not a link',
  ]) {
    assertEquals(fetchableUrl(bad), null, bad);
  }
});

Deno.test('sites that block robots need the posting text', () => {
  assert(needsPostingText('https://www.linkedin.com/jobs/view/123'));
  assert(needsPostingText('https://in.indeed.com/viewjob?jk=1'));
  assert(needsPostingText('https://www.naukri.com/job-listings-x'));
  assertFalse(needsPostingText('https://careers.acme.in/jobs/12'));
  // Not fooled by a look-alike host.
  assertFalse(needsPostingText('https://notlinkedin.com/jobs/1'));
});

const POSTING = {
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Junior Data Analyst',
  hiringOrganization: { '@type': 'Organization', name: 'Acme Analytics' },
  jobLocation: [{ '@type': 'Place', address: { addressLocality: 'Pune', addressRegion: 'MH', addressCountry: 'IN' } }],
  employmentType: ['FULL_TIME'],
  baseSalary: { '@type': 'MonetaryAmount', currency: 'INR', value: { minValue: 400000, maxValue: 600000, unitText: 'YEAR' } },
  validThrough: '2027-01-31T23:59:59+05:30',
  experienceRequirements: { '@type': 'OccupationalExperienceRequirements', monthsOfExperience: 12 },
  description: '&lt;p&gt;We are hiring a &lt;b&gt;Data Analyst&lt;/b&gt;.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;SQL&lt;/li&gt;&lt;li&gt;Power BI or Tableau&lt;/li&gt;&lt;/ul&gt;',
};

Deno.test('reads the posting\'s structured data, also inside @graph', () => {
  const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},${JSON.stringify(POSTING)}]}</script>
    <script type="application/ld+json">{ broken json </script></head><body>Hi</body></html>`;
  const [posting] = findJobPostings(html);
  assertEquals(posting.title, 'Junior Data Analyst');
  const text = postingText(posting);
  assertStringIncludes(text, 'Job title: Junior Data Analyst');
  assertStringIncludes(text, 'Company: Acme Analytics');
  assertStringIncludes(text, 'Location: Pune, MH, IN');
  assertStringIncludes(text, 'Salary: INR 400000 - 600000 per year');
  assertStringIncludes(text, 'Experience required: 1 years');
  assertStringIncludes(text, '• SQL');
  assertStringIncludes(text, '• Power BI or Tableau');
  assertFalse(text.includes('<b>'));
  assertEquals(postingDeadline(posting), '2027-01-31');
  assertFalse(postingExpired(posting, '2027-01-31'));
  assert(postingExpired(posting, '2027-02-01'));
});

Deno.test('a page without structured data gives its main text, without scripts or menus', () => {
  const body = 'Responsibilities include building dashboards. '.repeat(10);
  const html = `<html><body><nav>Home | About | Login</nav><script>var secret = 1;</script>
    <main><h1>Backend Engineer &amp; Ops</h1><p>${body}</p><ul><li>Go</li><li>Postgres</li></ul></main><footer>© Acme</footer></body></html>`;
  const { text, posting } = pagePosting(html);
  assertEquals(posting, null);
  assertStringIncludes(text, 'Backend Engineer & Ops');
  assertStringIncludes(text, '• Go\n• Postgres');
  for (const gone of ['Login', 'secret', '© Acme']) assertFalse(text.includes(gone), gone);
});

Deno.test('htmlToText keeps paragraphs and decodes entities', () => {
  assertEquals(htmlToText('<p>Pay: &#8377;5&nbsp;LPA</p><p>Apply&nbsp;now</p>'), 'Pay: ₹5 LPA\nApply now');
});

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

function fakeFetch(routes: Record<string, () => Response>): typeof fetch {
  return ((input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    const route = routes[url];
    return Promise.resolve(route ? route() : new Response('nope', { status: 404 }));
  }) as typeof fetch;
}

Deno.test('fetchPage follows redirects, but never to a private host', async () => {
  const html = '<html><body>ok</body></html>';
  const ok = await fetchPage('https://acme.in/j', fakeFetch({
    'https://acme.in/j': () => new Response(null, { status: 301, headers: { location: '/jobs/1' } }),
    'https://acme.in/jobs/1': () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }),
  }));
  assertEquals(ok, { kind: 'ok', html, url: 'https://acme.in/jobs/1' });

  const sneaky = await fetchPage('https://acme.in/j', fakeFetch({
    'https://acme.in/j': () => new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/latest' } }),
  }));
  assertEquals(sneaky, { kind: 'error', reason: 'unreachable' });
});

Deno.test('fetchPage says why a page could not be read', async () => {
  const cases: [number, string, 'unreachable' | 'blocked' | 'gone'][] = [[404, 'text/html', 'gone'], [410, 'text/html', 'gone'], [403, 'text/html', 'blocked'], [500, 'text/html', 'unreachable'], [200, 'application/pdf', 'blocked']];
  for (const [status, type, reason] of cases) {
    const res = await fetchPage('https://acme.in/j', fakeFetch({ 'https://acme.in/j': () => new Response('x', { status, headers: { 'content-type': type } }) }));
    assertEquals(res, { kind: 'error', reason }, `${status} ${type}`);
  }
  const big = await fetchPage('https://acme.in/j', fakeFetch({ 'https://acme.in/j': () => new Response('x'.repeat(MAX_PAGE_BYTES + 1), { headers: { 'content-type': 'text/html' } }) }));
  assertEquals(big, { kind: 'error', reason: 'too_large' });
  const thrown = await fetchPage('https://acme.in/j', (() => Promise.reject(new TypeError('dns'))) as typeof fetch);
  assertEquals(thrown, { kind: 'error', reason: 'unreachable' });
  assertEquals(await fetchPage('http://acme.in/j', fakeFetch({})), { kind: 'error', reason: 'unreachable' });
});

Deno.test('pageSaysClosed: closed wording, expiry, and live posting data', () => {
  assertEquals(pageSaysClosed('<main><p>We’re sorry, this job is no longer available.</p></main>', '2027-01-10'), true);
  assertEquals(pageSaysClosed('<main><p>APPLICATIONS ARE CLOSED</p></main>', '2027-01-10'), true);
  assertEquals(pageSaysClosed('<main><p>Data Analyst. Apply now.</p></main>', '2027-01-10'), false);
  const live = '<script type="application/ld+json">{"@type":"JobPosting","validThrough":"2027-02-01"}</script><main>Position has been filled</main>';
  assertEquals(pageSaysClosed(live, '2027-01-10'), false);
  assertEquals(pageSaysClosed(live, '2027-02-02'), true);
});

Deno.test('redirectedAway: a job link that lands on the careers home or job search', () => {
  assertEquals(redirectedAway('https://acme.in/careers/123-data-analyst', 'https://acme.in/careers'), true);
  assertEquals(redirectedAway('https://acme.in/careers/123-data-analyst', 'https://acme.in/en/careers/'), true);
  assertEquals(redirectedAway('https://jobs.acme.in/job/123', 'https://jobs.acme.in/'), true);
  assertEquals(redirectedAway('https://acme.in/careers/123', 'https://acme.in/careers/123'), false);
  assertEquals(redirectedAway('https://acme.in/careers/123', 'https://acme.in/careers/123-data-analyst'), false);
  assertEquals(redirectedAway('https://acme.in/careers', 'https://acme.in/careers'), false);
  assertEquals(redirectedAway('https://boards.example/acme?job=123', 'https://boards.example/acme'), false);
  assertEquals(redirectedAway('https://acme.in/careers/123', 'https://login.example.com/'), false);
  assertEquals(redirectedAway('https://www.acme.in/careers/123', 'https://acme.in/careers'), true);
});
