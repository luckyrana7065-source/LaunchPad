import type { JobSummary } from '@contracts/job';
import { EMPTY_RESUME } from '@contracts/resume.ts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { answerWith, argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { fitOpenJobs, listOpenJobs, openJobs } from './open-jobs';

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
const feedBody = (ids: string[]) =>
  new Response(
    JSON.stringify({ version: 1, etag: `v-${ids.join('')}`, jobs: ids.map((id) => ({ ...job(id), description_text: 'Requirements: SQL', company_domain: 'acme.example' })) }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
const versionBody = (etag: string) => new Response(JSON.stringify({ version: 1, etag }), { status: 200 });

describe('listOpenJobs', () => {
  it('reads only live jobs employers posted, newest first', async () => {
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('a') }], error: null } as never) : undefined));
    const jobs = await listOpenJobs();
    expect(jobs.map((j) => j.id)).toEqual(['a']);
    const [request] = requestsOn('jobs');
    expect(request.calls.filter(([m]) => m === 'eq').map(([, a]) => a)).toEqual([
      ['source', 'employer_posted'],
      ['status', 'active'],
      ['is_public', true],
    ]);
    expect(argsOf(request, 'order')).toEqual(['created_at', { ascending: false }]);
  });
});

describe('listOpenJobs with the website feed', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_JOBS_FEED_URL = FEED;
  });

  it('reads the cached feed, with descriptions, and never the database', async () => {
    feedAnswers(() => feedBody(['a', 'b']));
    const jobs = await listOpenJobs();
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
    expect(again.map((j) => j.id)).toEqual(['a']);
    expect(sent).toEqual([FEED, `${FEED}version/`]);
  });

  it('downloads the feed again when the version changed', async () => {
    const sent = feedAnswers(
      () => feedBody(['a']),
      () => versionBody('v-ab'),
      () => feedBody(['a', 'b']),
    );
    await listOpenJobs();
    expect((await listOpenJobs()).map((j) => j.id)).toEqual(['a', 'b']);
    expect(sent).toEqual([FEED, `${FEED}version/`, FEED]);
  });

  it('falls back to the database when the feed is down, so the list never empties', async () => {
    feedAnswers(() => new Response('down', { status: 503 }));
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('db') }], error: null } as never) : undefined));
    expect((await listOpenJobs()).map((j) => j.id)).toEqual(['db']);
  });

  it('falls back too when the feed answers something it does not understand', async () => {
    feedAnswers(() => new Response(JSON.stringify({ version: 2, items: [] }), { status: 200 }));
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('db') }], error: null } as never) : undefined));
    expect((await listOpenJobs()).map((j) => j.id)).toEqual(['db']);
  });

  it('ignores a feed address that is not https', async () => {
    process.env.EXPO_PUBLIC_JOBS_FEED_URL = 'http://naukriswitch.com/api/open-jobs/';
    const sent = feedAnswers();
    answerWith(({ on }) => (on === 'jobs' ? ({ data: [{ ...job('db') }], error: null } as never) : undefined));
    expect((await listOpenJobs()).map((j) => j.id)).toEqual(['db']);
    expect(sent).toHaveLength(0);
  });
});

describe('fitOpenJobs', () => {
  const sql = job('sql', { title: 'SQL Analyst', required_skills: ['SQL'], created_at: '2027-01-01T00:00:00Z' });
  const java = job('java', { title: 'Java Developer', required_skills: ['Java', 'Spring Boot', 'Kafka'], created_at: '2027-01-05T00:00:00Z' });
  const basis = { resume: EMPTY_RESUME, skillNames: ['SQL', 'MS Excel'], onboarding: null };

  it('scores every job for the person and puts the best fit first', () => {
    const [first, second] = fitOpenJobs([java, sql], basis, new Date('2027-01-10'));
    expect(first.job.id).toBe('sql');
    expect(first.fit!.score).toBeGreaterThan(second.fit!.score);
    expect(first.fit!.matchedSkills).toContain('SQL');
  });

  it('with nothing known about the person yet, shows the newest first and no scores', () => {
    const list = fitOpenJobs([sql, java], null);
    expect(list.map((i) => i.job.id)).toEqual(['java', 'sql']);
    expect(list.every((i) => i.fit === null)).toBe(true);
  });
});
