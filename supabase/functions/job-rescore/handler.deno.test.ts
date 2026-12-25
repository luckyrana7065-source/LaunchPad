import { assert, assertEquals } from 'jsr:@std/assert@1';
import { RESCORE_MAX_JOBS } from '../_shared/contracts/job.ts';
import { EMPTY_RESUME } from '../_shared/contracts/resume.ts';
import type { LogEntry } from '../job-from-screenshot/handler.ts';
import { authenticate, FakeStore, OTHER_USER, post, USER } from '../job-from-screenshot/testing.ts';
import { createRescoreHandler } from './handler.ts';

function setup() {
  const store = new FakeStore();
  const job = store.addJob({ fingerprint: 'fp', title: 'Data Analyst', required_skills: ['SQL'] });
  store.userJobs.push({ user_id: USER, job_id: job.id, fit_score: 10, fit_breakdown: null, tracker_status: 'applied', fit_unlocked_at: '2026-12-01T00:00:00Z' });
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

Deno.test('rescore: many jobs in one request, each against its own résumé, saved in one go', async () => {
  const { handler, store, job, logs } = setup();
  const second = store.addJob({ fingerprint: 'fp2', title: 'Accountant', required_skills: ['Tally'] });
  store.userJobs.push({ user_id: USER, job_id: second.id, fit_score: 5, fit_breakdown: null, tracker_status: 'interviewing', fit_unlocked_at: '2026-12-01T00:00:00Z' });
  const theirs = store.addJob({ fingerprint: 'fp3', title: 'Not mine' });
  store.userJobs.push({ user_id: OTHER_USER, job_id: theirs.id, fit_score: null, fit_breakdown: null, tracker_status: 'saved' });
  const copy = (id: string, skill: string, updated_at: string) => ({
    id,
    user_id: USER,
    content: { ...EMPTY_RESUME, skills: [{ label: 'Tools', items: [skill] }] },
    is_primary: false,
    updated_at,
    target_job_id: second.id,
  });
  store.resumes.push(
    { id: 'main', user_id: USER, content: { ...EMPTY_RESUME, skills: [{ label: 'Data', items: ['SQL'] }] }, is_primary: true, updated_at: '2026-12-20' },
    copy('new-copy', 'Tally', '2026-12-19'),
    copy('old-copy', 'Excel', '2026-12-01'),
  );
  const r = await call(handler, post({ jobId: job.id, jobIds: [job.id, second.id, theirs.id, job.id] }));
  assertEquals(r.status, 200);
  assertEquals(r.json.fits.map((f: { jobId: string }) => f.jobId), [job.id, second.id], 'only their own jobs, once each');
  assertEquals(r.json.fits[0].fit.matchedSkills, ['SQL']);
  assertEquals(r.json.fits[1].fit.matchedSkills, ['Tally'], 'the latest tailored copy for that job');
  assertEquals(r.json.fit, r.json.fits[0].fit);
  assertEquals(store.userJobs.map((u) => u.tracker_status), ['applied', 'interviewing', 'saved']);
  assertEquals(store.userJobs[1].fit_breakdown, r.json.fits[1].fit);
  assertEquals(store.userJobs[2].fit_score, null);
  assertEquals(store.saves, 1);
  assertEquals(logs[0].jobs, 2);
});

Deno.test('rescore: the same score alone or among many', async () => {
  const { handler, store, job } = setup();
  store.skills[USER] = ['SQL'];
  const alone = await call(handler, post({ jobId: job.id }));
  const many = await call(handler, post({ jobId: job.id, jobIds: [job.id] }));
  assertEquals(many.json.fits, [{ jobId: job.id, fit: alone.json.fit }]);
});

Deno.test('rescore: none of the jobs left on the list is an empty answer; too many is refused', async () => {
  const { handler, store } = setup();
  const gone = '99999999-9999-4999-8999-999999999999';
  assertEquals(await call(handler, post({ jobId: gone, jobIds: [gone] })), { status: 200, json: { fit: null, fits: [] } });
  assertEquals(store.saves, 0);
  assertEquals((await call(handler, post({ jobId: gone, jobIds: Array(RESCORE_MAX_JOBS + 1).fill(gone) }))).status, 400);
  assertEquals((await call(handler, post({ jobId: gone, jobIds: Array(RESCORE_MAX_JOBS).fill(gone) }))).status, 200, 'the most jobs fit in the size limit');
});

// ---- Job Fit checks: one from the daily scan quota per job not unlocked yet -------------------

function openJob(store: FakeStore) {
  const j = store.addJob({ fingerprint: null, title: 'SQL Analyst', required_skills: ['SQL'] });
  const stored = store.jobs.find((x) => x.id === j.id)!;
  stored.source = 'employer_posted';
  return j;
}

Deno.test('check: an open job takes one check, goes on the list, and is free after that', async () => {
  const { handler, store } = setup();
  store.skills[USER] = ['SQL'];
  const job = openJob(store);
  const first = await call(handler, post({ jobId: job.id, open: true }));
  assertEquals(first.status, 200);
  assert(first.json.fit !== null);
  assertEquals(store.consumed, 1);
  const link = store.userJobs.find((u) => u.user_id === USER && u.job_id === job.id)!;
  assertEquals(link.tracker_status, 'saved');
  assert(link.fit_unlocked_at);
  assertEquals((await call(handler, post({ jobId: job.id }))).status, 200);
  assertEquals(store.consumed, 1, 're-check charged');
});

Deno.test('check: a saved job without a fit takes a check too (saving gives no free fit)', async () => {
  const { handler, store } = setup();
  store.skills[USER] = ['SQL'];
  const job = openJob(store);
  store.userJobs.push({ user_id: USER, job_id: job.id, fit_score: null, fit_breakdown: null, tracker_status: 'applied' });
  assertEquals((await call(handler, post({ jobId: job.id }))).status, 200);
  assertEquals(store.consumed, 1);
});

Deno.test('check: no checks left today → 429, and the job is not put on the list', async () => {
  const { handler, store } = setup();
  store.skills[USER] = ['SQL'];
  store.quotaLeft = 0;
  const job = openJob(store);
  const r = await call(handler, post({ jobId: job.id, open: true }));
  assertEquals(r.status, 429);
  assertEquals(r.json.error, 'quota_exceeded');
  assertEquals(store.userJobs.some((u) => u.job_id === job.id), false);
});

Deno.test('check: with nothing to score against, no check is taken and nothing is saved', async () => {
  const { handler, store } = setup();
  const job = openJob(store);
  const r = await call(handler, post({ jobId: job.id, open: true }));
  assertEquals(r.json, { fit: null });
  assertEquals(store.consumed, 0);
  assertEquals(store.userJobs.some((u) => u.job_id === job.id), false);
});

Deno.test('check: a job that is not open, or someone else\'s, can\'t be checked', async () => {
  const { handler, store } = setup();
  store.skills[USER] = ['SQL'];
  const closed = openJob(store);
  store.closedJobs.add(closed.id);
  assertEquals((await call(handler, post({ jobId: closed.id, open: true }))).status, 404);
  const own = store.addJob({ fingerprint: 'theirs', title: 'Their job' });
  store.userJobs.push({ user_id: OTHER_USER, job_id: own.id, fit_score: null, fit_breakdown: null, tracker_status: 'saved' });
  assertEquals((await call(handler, post({ jobId: own.id, open: true }))).status, 404);
  assertEquals(store.consumed, 0);
});

Deno.test('check: a list re-check scores only unlocked jobs and never takes a check', async () => {
  const { handler, store, job } = setup();
  store.skills[USER] = ['SQL'];
  const locked = openJob(store);
  store.userJobs.push({ user_id: USER, job_id: locked.id, fit_score: null, fit_breakdown: null, tracker_status: 'saved' });
  const r = await call(handler, post({ jobId: job.id, jobIds: [locked.id] }));
  assertEquals(r.status, 200);
  assertEquals(r.json.fits.map((f: { jobId: string }) => f.jobId), [job.id]);
  assertEquals(store.consumed, 0);
  assertEquals(store.userJobs.find((u) => u.job_id === locked.id)!.fit_score, null);
});
