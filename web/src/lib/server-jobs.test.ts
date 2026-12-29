import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
const { feedJobs, liveJob, liveJobCount, liveJobs } = await import('./server-jobs.ts');

const ID = '0b7c3c1e-1111-4222-8333-444455556666';
const row = { id: ID, title: 'Data Analyst', company_name: 'Acme', created_at: '2026-12-20T10:00:00Z', apply_url: 'https://acme.example/jobs/1', required_skills: ['SQL'] };
const realFetch = globalThis.fetch;
const calls: string[] = [];
function answer(by: (url: string) => Response) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    return by(url);
  }) as typeof fetch;
}
afterEach(() => {
  globalThis.fetch = realFetch;
  calls.length = 0;
  delete process.env.NEXT_PHASE;
});

test('the list is read with a GET the CDN can cache', async () => {
  answer(() => Response.json([row]));
  const jobs = await liveJobs();
  assert.equal(jobs.length, 1);
  assert.match(calls[0], /^https:\/\/demo\.supabase\.co\/rest\/v1\/rpc\/public_jobs\?max_jobs=500$/);
});

test('a made-up or closed job id never reaches the job query', async () => {
  answer(() => Response.json([row]));
  assert.equal(await liveJob('not-an-id'), null);
  assert.equal(calls.length, 0);
  assert.equal(await liveJob('ffffffff-1111-4222-8333-444455556666'), null);
  assert.deepEqual(calls.map((u) => u.split('?')[0].split('/').pop()), ['public_jobs']);
});

test('a live job is read with its description', async () => {
  answer((url) => Response.json(url.includes('public_job?') ? [{ ...row, description_text: 'Full post' }] : [row]));
  const job = await liveJob(ID);
  assert.equal(job?.title, 'Data Analyst');
  assert.ok(calls.some((u) => u.endsWith(`/rpc/public_job?job=${ID}`)));
});

test('when the database fails after launch, it throws so the last good page stays up', async () => {
  answer(() => new Response('down', { status: 503 }));
  await assert.rejects(liveJobs(), /public_jobs answered 503/);
});

test('while building, an unreachable database means no jobs yet, not a failed build', async () => {
  process.env.NEXT_PHASE = 'phase-production-build';
  answer(() => new Response('down', { status: 503 }));
  assert.deepEqual(await liveJobs(), []);
});

test("the app's feed asks for the newest 100 with descriptions", async () => {
  answer(() => Response.json([{ ...row, description_text: 'Full post' }]));
  const jobs = await feedJobs();
  assert.equal(jobs[0].description_text, 'Full post');
  assert.match(calls[0], /\/rpc\/public_jobs\?max_jobs=100&with_description=true$/);
});

test('how many jobs are live is read with a GET the CDN can cache, with no query', async () => {
  answer(() => Response.json(1234));
  assert.equal(await liveJobCount(), 1234);
  assert.equal(calls[0], 'https://demo.supabase.co/rest/v1/rpc/public_jobs_count');
});

test('a count in another shape, or one that can’t be read, is no count: the feed still goes out', async () => {
  const warn = console.warn;
  const warned: string[] = [];
  console.warn = (message: string) => void warned.push(message);
  try {
    answer(() => Response.json([{ count: 5 }]));
    assert.equal(await liveJobCount(), null);
    // Before the migration has run, the database doesn't know the function.
    answer(() => Response.json({ code: 'PGRST202', message: 'Could not find the function' }, { status: 404 }));
    assert.equal(await liveJobCount(), null);
    answer(() => new Response('down', { status: 503 }));
    assert.equal(await liveJobCount(), null);
  } finally {
    console.warn = warn;
  }
  assert.equal(warned.length, 3);
  assert.match(warned[0], /public_jobs_count answered something else/);
  assert.match(warned[1], /public_jobs_count answered 404/);
});
