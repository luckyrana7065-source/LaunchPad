import type { JobSummary } from '@contracts/job';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { answerWith, argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { checkOpenJobFit, checksLeft, listOpenJobs, loadFitChecks, loadMoreOpenJobs, OPEN_JOBS_LIMIT, OPEN_JOBS_PAGE, openJobs, saveOpenJob } from './open-jobs';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/lib/functions', () => ({ invokeFunction: jest.fn() }));

const job = (id: string, overrides: Partial<JobSummary> = {}): JobSummary => ({
  id,
  title: 'Data Analyst',
  company_name: 'Acme',
  location: 'Pune',
  work_mode: 'onsite',
  employment_type: 'full_time',
  required_skills: [],
  preferred_skills: [],
  experience_min: null,
  experience_max: null,
  education: null,
  salary_min: null,
  salary_max: null,
  salary_currency: null,
  salary_period: 'unknown',
  description_text: null,
  apply_url: `https://acme.example/jobs/${id}`,
  deadline: null,
  created_at: '2027-01-01T00:00:00Z',
  ...overrides,
});

const FEED = 'https://naukriswitch.com/api/open-jobs/';
const realFetch = global.fetch;

beforeEach(async () => {
  resetFake();
  openJobs.clear();
  delete process.env.EXPO_PUBLIC_JOBS_FEED_URL;
  await AsyncStorage.clear();
});
afterEach(() => {
  global.fetch = realFetch;
});

/** Answers feed requests in turn; records the address of each. */
function feedAnswers(...answers: (() => Response)[]) {
  const sent: string[] = [];
  global.fetch = jest.fn(async (url: unknown) => {
    sent.push(String(url));
    const next = answers.shift();
    if (!next) throw new Error('no more answers');
    return next();
  }) as unknown as typeof fetch;
  return sent;
}
const feedBody = (ids: string[], extra: { total?: number } = {}) =>
  new Response(
    JSON.stringify({ version: 1, etag: `v-${ids.join('')}`, ...extra, jobs: ids.map((id) => ({ ...job(id), description_text: 'Requirements: SQL', company_domain: 'acme.example' })) }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );

/** `n` live jobs, newest first, one a minute, named from `from` on (j0, j1, …). */
const jobsFrom = (from: number, n: number) =>
  Array.from({ length: n }, (_, i) => job(`j${from + i}`, { created_at: new Date(Date.UTC(2027, 0, 10, 12) - (from + i) * 60_000).toISOString() }));
const ids = (list: { id: string }[]) => list.map((j) => j.id);
const versionBody = (etag: string) => new Response(JSON.stringify({ version: 1, etag }), { status: 200 });

describe('listOpenJobs', () => {
  it('reads only live jobs employers posted, newest first', async () => {
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('a') }], error: null } as never) : undefined));
    const { jobs } = await listOpenJobs();
    expect(jobs.map((j) => j.id)).toEqual(['a']);
    const [request] = requestsOn('jobs');
    expect(request.calls.filter(([m]) => m === 'eq').map(([, a]) => a)).toEqual([
      ['source', 'employer_posted'],
      ['status', 'active'],
      ['is_public', true],
    ]);
    // Newest first, then by id: public_jobs' order, so "Load more" carries on exactly after it.
    expect(request.calls.filter(([m]) => m === 'order').map(([, a]) => a)).toEqual([
      ['created_at', { ascending: false }],
      ['id', { ascending: false }],
    ]);
    expect(argsOf(request, 'limit')).toEqual([OPEN_JOBS_LIMIT]);
  });

  it('says how many are live, from the database, and that more are left to load', async () => {
    answerWith(({ on }) => {
      if (on === 'jobs') return { data: jobsFrom(0, OPEN_JOBS_LIMIT) } as never;
      if (on === 'rpc:public_jobs_count') return { data: 1234 } as never;
      return undefined;
    });
    const list = await listOpenJobs();
    expect(list.jobs).toHaveLength(100);
    expect(list.total).toBe(1234);
    expect(list.more).toBe(true);
  });

  it('nothing more to load when every live job is already here', async () => {
    answerWith(({ on }) => {
      if (on === 'jobs') return { data: jobsFrom(0, 7) } as never;
      if (on === 'rpc:public_jobs_count') return { data: 7 } as never;
      return undefined;
    });
    expect(await listOpenJobs()).toMatchObject({ total: 7, more: false });
  });

  it('a count that fails never stops the list: no count, and more only if the read came back full', async () => {
    answerWith(({ on }) => {
      if (on === 'jobs') return { data: jobsFrom(0, OPEN_JOBS_LIMIT) } as never;
      if (on === 'rpc:public_jobs_count') return { error: { code: 'PGRST202', message: 'Could not find the function' } } as never;
      return undefined;
    });
    const full = await listOpenJobs();
    expect(full).toMatchObject({ total: null, more: true });
    expect(full.jobs).toHaveLength(100);
    answerWith(({ on }) => (on === 'jobs' ? ({ data: jobsFrom(0, 3) } as never) : undefined));
    expect(await listOpenJobs()).toMatchObject({ total: null, more: false });
  });
});

describe('listOpenJobs with the website feed', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_JOBS_FEED_URL = FEED;
  });

  it('reads the cached feed, with descriptions, and never the database', async () => {
    feedAnswers(() => feedBody(['a', 'b']));
    const { jobs } = await listOpenJobs();
    expect(jobs.map((j) => j.id)).toEqual(['a', 'b']);
    expect(jobs[0].description_text).toBe('Requirements: SQL');
    expect(requestsOn('jobs')).toHaveLength(0);
  });

  it('next time reads only the version, and keeps its copy when the jobs are the same', async () => {
    const sent = feedAnswers(
      () => feedBody(['a']),
      () => versionBody('v-a'),
    );
    await listOpenJobs();
    const again = await listOpenJobs();
    expect(ids(again.jobs)).toEqual(['a']);
    expect(sent).toEqual([FEED, `${FEED}version/`]);
  });

  it('downloads the feed again when the version changed', async () => {
    const sent = feedAnswers(
      () => feedBody(['a']),
      () => versionBody('v-ab'),
      () => feedBody(['a', 'b']),
    );
    await listOpenJobs();
    expect(ids((await listOpenJobs()).jobs)).toEqual(['a', 'b']);
    expect(sent).toEqual([FEED, `${FEED}version/`, FEED]);
  });

  it('falls back to the database when the feed is down, so the list never empties', async () => {
    feedAnswers(() => new Response('down', { status: 503 }));
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('db') }], error: null } as never) : undefined));
    expect(ids((await listOpenJobs()).jobs)).toEqual(['db']);
  });

  it('falls back too when the feed answers something it does not understand', async () => {
    feedAnswers(() => new Response(JSON.stringify({ version: 2, items: [] }), { status: 200 }));
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('db') }], error: null } as never) : undefined));
    expect(ids((await listOpenJobs()).jobs)).toEqual(['db']);
  });

  it('carries how many jobs are live, and keeps it with its copy for the next time', async () => {
    const sent = feedAnswers(
      () => feedBody(['a', 'b'], { total: 2345 }),
      () => versionBody('v-ab'),
    );
    expect(await listOpenJobs()).toMatchObject({ total: 2345, more: true });
    expect(await listOpenJobs()).toMatchObject({ total: 2345, more: true });
    expect(sent).toEqual([FEED, `${FEED}version/`]);
    expect(requestsOn('rpc:public_jobs_count')).toHaveLength(0);
  });

  it('a count of every job it carries: nothing more to load', async () => {
    feedAnswers(() => feedBody(['a', 'b'], { total: 2 }));
    expect(await listOpenJobs()).toMatchObject({ total: 2, more: false });
  });

  it('an older feed without the count: no count, and more only after a full feed', async () => {
    feedAnswers(() => feedBody(['a', 'b']));
    expect(await listOpenJobs()).toMatchObject({ total: null, more: false });
    await AsyncStorage.clear();
    feedAnswers(() => feedBody(ids(jobsFrom(0, OPEN_JOBS_LIMIT))));
    expect(await listOpenJobs()).toMatchObject({ total: null, more: true });
  });

  it('a count that is not a whole number is no count', async () => {
    feedAnswers(() => feedBody(['a'], { total: -1 }));
    expect((await listOpenJobs()).total).toBeNull();
  });

  it('ignores a feed address that is not https', async () => {
    process.env.EXPO_PUBLIC_JOBS_FEED_URL = 'http://naukriswitch.com/api/open-jobs/';
    const sent = feedAnswers();
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('db') }], error: null } as never) : undefined));
    expect(ids((await listOpenJobs()).jobs)).toEqual(['db']);
    expect(sent).toHaveLength(0);
  });
});

describe('loadMoreOpenJobs', () => {
  /** The first 100 live jobs of `total`, and the database's pages after them, as public_jobs_after answers. */
  function live(total: number, { failAfter = false, counted = total }: { failAfter?: boolean; counted?: number } = {}) {
    const all = jobsFrom(0, total);
    answerWith((request) => {
      if (request.on === 'jobs') return { data: all.slice(0, OPEN_JOBS_LIMIT) } as never;
      if (request.on === 'rpc:public_jobs_count') return { data: counted } as never;
      if (request.on === 'rpc:public_jobs_after') {
        if (failAfter) return { error: { code: '57014', message: 'canceling statement due to statement timeout' } } as never;
        const [{ after_created, after_id, max_jobs }] = argsOf(request, 'rpc') as [{ after_created: string; after_id: string; max_jobs: number }];
        const at = all.findIndex((j) => j.created_at === after_created && j.id === after_id);
        return { data: all.slice(at + 1, at + 1 + max_jobs) } as never;
      }
      return undefined;
    });
    return all;
  }
  const pages = () => requestsOn('rpc:public_jobs_after').map((r) => (argsOf(r, 'rpc') as [unknown])[0]);

  it('reads the next 50 after the last job loaded and adds them, keeping the count', async () => {
    const all = live(230);
    await openJobs.load();
    await loadMoreOpenJobs();
    expect(pages()).toEqual([{ after_created: all[99].created_at, after_id: 'j99', max_jobs: OPEN_JOBS_PAGE }]);
    const now = openJobs.snapshot().data!;
    expect(ids(now.jobs)).toEqual(ids(all.slice(0, 150)));
    expect(now).toMatchObject({ total: 230, more: true });
  });

  it('carries on page by page to the last job, and then reads no more', async () => {
    const all = live(230);
    await openJobs.load();
    await loadMoreOpenJobs();
    await loadMoreOpenJobs();
    await loadMoreOpenJobs();
    expect(ids(openJobs.snapshot().data!.jobs)).toEqual(ids(all));
    expect(openJobs.snapshot().data).toMatchObject({ total: 230, more: false });
    await loadMoreOpenJobs();
    expect(pages()).toHaveLength(3);
  });

  it('stops when it has every job the count says, with no empty read after', async () => {
    const all = live(200);
    await openJobs.load();
    await loadMoreOpenJobs();
    await loadMoreOpenJobs();
    expect(openJobs.snapshot().data).toMatchObject({ total: 200, more: false });
    expect(ids(openJobs.snapshot().data!.jobs)).toEqual(ids(all));
    await loadMoreOpenJobs();
    expect(pages()).toHaveLength(2);
  });

  it('at the end the count is what was read, so the list and its count agree', async () => {
    // The count said 230 (the feed's, minutes old); two jobs closed since.
    const all = live(228, { counted: 230 });
    await openJobs.load();
    expect(openJobs.snapshot().data!.total).toBe(230);
    await loadMoreOpenJobs();
    await loadMoreOpenJobs();
    await loadMoreOpenJobs();
    expect(openJobs.snapshot().data).toMatchObject({ total: 228, more: false });
    expect(openJobs.snapshot().data!.jobs).toHaveLength(all.length);
  });

  it('a job already loaded is never listed twice', async () => {
    const all = live(120);
    await openJobs.load();
    answerWith((request) => (request.on === 'rpc:public_jobs_after' ? ({ data: [all[99], all[100]] } as never) : undefined));
    await loadMoreOpenJobs();
    expect(ids(openJobs.snapshot().data!.jobs)).toEqual(ids(all.slice(0, 101)));
  });

  it('two taps at once read the page once', async () => {
    live(230);
    await openJobs.load();
    await Promise.all([loadMoreOpenJobs(), loadMoreOpenJobs()]);
    expect(pages()).toHaveLength(1);
    expect(openJobs.snapshot().data!.jobs).toHaveLength(150);
  });

  it('when the page can’t be read it says so, and the list stays as it was', async () => {
    live(230, { failAfter: true });
    await openJobs.load();
    await expect(loadMoreOpenJobs()).rejects.toThrow(/statement timeout/);
    expect(openJobs.snapshot().data).toMatchObject({ total: 230, more: true });
    expect(openJobs.snapshot().data!.jobs).toHaveLength(100);
  });

  it('nothing to read when every job is loaded, or before the list is', async () => {
    await loadMoreOpenJobs();
    live(40);
    await openJobs.load();
    await loadMoreOpenJobs();
    expect(pages()).toHaveLength(0);
  });

  it('a page read while the list was read again is dropped: the next one starts from the new list', async () => {
    live(230);
    await openJobs.load();
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    const all = jobsFrom(0, 230);
    answerWith((request) => {
      if (request.on === 'rpc:public_jobs_after') return held.then(() => ({ data: all.slice(100, 150) }) as never);
      if (request.on === 'jobs') return { data: jobsFrom(-1, OPEN_JOBS_LIMIT) } as never;
      if (request.on === 'rpc:public_jobs_count') return { data: 231 } as never;
      return undefined;
    });
    const more = loadMoreOpenJobs();
    await openJobs.load({ force: true });
    release();
    await more;
    expect(ids(openJobs.snapshot().data!.jobs)).toEqual(ids(jobsFrom(-1, OPEN_JOBS_LIMIT)));
  });
});

describe('Job Fit checks', () => {
  const invoke = () => jest.requireMock('@/lib/functions').invokeFunction as jest.Mock;
  const quotaError = () => ({ name: 'FunctionsHttpError', context: { status: 429, clone: () => ({ json: async () => ({ error: 'quota_exceeded' }) }), json: async () => ({ error: 'quota_exceeded' }) } });

  beforeEach(() => {
    invoke().mockReset();
    answerWith(({ on }) => (on === 'user_jobs' ? ({ data: [], error: null } as never) : undefined));
  });

  it('a check goes to the server as an open job and the lists are read again', async () => {
    invoke().mockResolvedValue({ data: { fit: { score: 72, components: {}, matchedSkills: [], missingRequiredSkills: [], missingPreferredSkills: [], knockouts: [] } }, error: null });
    const fit = await checkOpenJobFit('job-1');
    expect(fit?.score).toBe(72);
    expect(invoke()).toHaveBeenCalledWith('job-rescore', expect.objectContaining({ body: { jobId: 'job-1', open: true } }));
    expect(requestsOn('user_jobs').length).toBeGreaterThan(0);
  });

  it('no checks left today comes back as quota_exceeded', async () => {
    invoke().mockResolvedValue({ data: null, error: quotaError() });
    await expect(checkOpenJobFit('job-1')).rejects.toMatchObject({ code: 'quota_exceeded' });
  });

  it('nothing to score against yet: no fit, and the caller asks for a résumé', async () => {
    invoke().mockResolvedValue({ data: { fit: null }, error: null });
    expect(await checkOpenJobFit('job-1')).toBeNull();
  });

  it('saving an open job never works out its fit (that would be a free check)', async () => {
    answerWith(() => ({ data: null, error: null }) as never);
    await saveOpenJob('job-1');
    expect(requestsOn('rpc:save_public_job')).toHaveLength(1);
    expect(invoke()).not.toHaveBeenCalled();
  });

  it('reads today’s checks used and allowed', async () => {
    answerWith(({ on }) => (on === 'rpc:my_fit_checks' ? ({ data: [{ used: 1, daily_limit: 3 }], error: null } as never) : undefined));
    const checks = await loadFitChecks();
    expect(checks).toEqual({ used: 1, limit: 3 });
    expect(checksLeft(checks)).toBe(2);
    expect(checksLeft({ used: 5, limit: 3 })).toBe(0);
    expect(checksLeft(undefined)).toBeNull();
  });
});
