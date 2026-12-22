import { assert, assertEquals } from 'jsr:@std/assert@1';
import { EMPTY_RESUME } from '../_shared/contracts/resume.ts';
import type { LogEntry } from '../job-from-screenshot/handler.ts';
import { authenticate, FakeStore, OTHER_USER, post, USER } from '../job-from-screenshot/testing.ts';
import { createRescoreHandler } from './handler.ts';

function setup() {
  const store = new FakeStore();
  const job = store.addJob({ fingerprint: 'fp', title: 'Data Analyst', required_skills: ['SQL'] });
  store.userJobs.push({ user_id: USER, job_id: job.id, fit_score: 10, fit_breakdown: null, tracker_status: 'applied' });
  const logs: LogEntry[] = [];
  const handler = createRescoreHandler({ authenticate, store, now: () => new Date('2026-12-18T00:00:00Z'), log: (e) => logs.push(e) });
  return { store, job, handler, logs };
}

async function call(handler: (r: Request) => Promise<Response>, req: Request) {
  const res = await handler(req);
  return { status: res.status, json: res.status === 204 ? null : await res.json() };
}

Deno.test('rescore: preflight and method', async () => {
  const { handler } = setup();
  assertEquals((await handler(new Request('http://x', { method: 'OPTIONS' }))).status, 204);
  assertEquals((await call(handler, post(null, { method: 'GET' }))).status, 405);
});

Deno.test('rescore: auth and validation', async () => {
  const { handler } = setup();
  assertEquals((await call(handler, post({ jobId: 'x' }, { token: null }))).status, 401);
  assertEquals((await call(handler, post({ jobId: 'not-a-uuid' }))).status, 400);
  assertEquals((await call(handler, post('nope'))).status, 400);
});

Deno.test('rescore: recomputes and keeps the tracker status, no quota used', async () => {
  const { handler, store, job } = setup();
  store.skills[USER] = ['SQL'];
  store.quotaLeft = 0;
  const r = await call(handler, post({ jobId: job.id }));
  assertEquals(r.status, 200);
  assert(r.json.fit !== null);
  assertEquals(store.userJobs[0].fit_breakdown, r.json.fit);
  assertEquals(store.userJobs[0].tracker_status, 'applied');
  assertEquals(store.consumed, 0);
});

Deno.test('rescore: with nothing to score against, the old score is cleared', async () => {
  const { handler, store, job } = setup();
  const r = await call(handler, post({ jobId: job.id }));
  assertEquals(r.json, { fit: null });
  assertEquals(store.userJobs[0].fit_score, null);
});

Deno.test('rescore: a job the user is not linked to → 404', async () => {
  const { handler, store } = setup();
  store.skills[USER] = ['SQL'];
  const other = store.addJob({ fingerprint: 'other' });
  store.userJobs.push({ user_id: OTHER_USER, job_id: other.id, fit_score: null, fit_breakdown: null, tracker_status: 'saved' });
  const r = await call(handler, post({ jobId: other.id }));
  assertEquals(r.status, 404);
  assertEquals(store.userJobs.filter((u) => u.user_id === USER).length, 1);
});

Deno.test('rescore: a specific résumé must be the user’s', async () => {
  const { handler, store, job } = setup();
  const mine = '55555555-5555-4555-8555-555555555555';
  const theirs = '66666666-6666-4666-8666-666666666666';
  store.resumes.push(
    { id: mine, user_id: USER, content: EMPTY_RESUME, is_primary: false, updated_at: '2026-12-01' },
    { id: theirs, user_id: OTHER_USER, content: EMPTY_RESUME, is_primary: true, updated_at: '2026-12-01' },
  );
  assertEquals((await call(handler, post({ jobId: job.id, resumeId: theirs }))).status, 404);
  const ok = await call(handler, post({ jobId: job.id, resumeId: mine }));
  assertEquals(ok.status, 200);
  assert(ok.json.fit !== null);
});

Deno.test('rescore: without a résumé id, scores against the job’s tailored copy, not the main résumé', async () => {
  const { handler, store, job } = setup();
  store.resumes.push(
    { id: 'main', user_id: USER, content: EMPTY_RESUME, is_primary: true, updated_at: '2026-12-20' },
    {
      id: 'copy',
      user_id: USER,
      content: { ...EMPTY_RESUME, skills: [{ label: 'Data', items: ['SQL'] }] },
      is_primary: false,
      updated_at: '2026-12-01',
      target_job_id: job.id,
    },
  );
  const r = await call(handler, post({ jobId: job.id }));
  assertEquals(r.status, 200);
  assertEquals(r.json.fit.matchedSkills, ['SQL']);
});
