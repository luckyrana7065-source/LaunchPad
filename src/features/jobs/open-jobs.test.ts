import type { JobSummary } from '@contracts/job';
import { EMPTY_RESUME } from '@contracts/resume.ts';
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

beforeEach(() => {
  resetFake();
  openJobs.clear();
});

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
