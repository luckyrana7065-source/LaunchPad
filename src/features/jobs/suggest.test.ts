import type { JobSummary } from '@contracts/job';
import { hasSuggestionProfile, suggestJobs, SUGGESTIONS_LIMIT, type SuggestionProfile } from './suggest';
import { joinNames, suggestionWhy } from './suggest-copy';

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

const profile = (overrides: Partial<SuggestionProfile> = {}): SuggestionProfile => ({
  goal: null,
  roles: [],
  skills: [],
  years: null,
  city: null,
  relocate: null,
  remote: null,
  ...overrides,
});

const ids = (list: { job: JobSummary }[]) => list.map((s) => s.job.id);

describe('hasSuggestionProfile', () => {
  it('needs a goal, a liked role or a skill', () => {
    expect(hasSuggestionProfile(null)).toBe(false);
    expect(hasSuggestionProfile(profile({ city: 'Pune', years: 2 }))).toBe(false);
    expect(hasSuggestionProfile(profile({ goal: 'Data Analyst' }))).toBe(true);
    expect(hasSuggestionProfile(profile({ roles: [{ title: 'Tester', from: 'interest' }] }))).toBe(true);
    expect(hasSuggestionProfile(profile({ skills: ['SQL'] }))).toBe(true);
  });
});

describe('suggestJobs', () => {
  it('suggests nothing without a profile', () => {
    expect(suggestJobs([job('a')], null)).toEqual([]);
    expect(suggestJobs([job('a')], profile())).toEqual([]);
  });

  it('suggests jobs like the career goal, and says so', () => {
    const list = suggestJobs([job('a'), job('b', { title: 'Frontend Developer' }), job('c', { title: 'Senior Data Analyst' })], profile({ goal: 'Data Analyst' }));
    expect(ids(list)).toEqual(['a', 'c']);
    expect(list[0].reasons[0]).toEqual({ kind: 'goal' });
  });

  it('suggests a job with another title when the person has enough of its skills', () => {
    const p = profile({ skills: ['SQL', 'Excel', 'Python'] });
    const list = suggestJobs(
      [
        job('bi', { title: 'Business Intelligence Associate', required_skills: ['SQL', 'Excel', 'Tableau'] }),
        job('java', { title: 'Backend Engineer', required_skills: ['Java', 'Spring Boot', 'Kafka'] }),
        job('one', { title: 'Operations Executive', required_skills: ['SQL', 'SAP', 'Tally', 'Logistics', 'Procurement'] }),
      ],
      p,
    );
    expect(ids(list)).toEqual(['bi']);
    expect(list[0].reasons).toContainEqual({ kind: 'skills', matched: ['SQL', 'Excel'], count: 2 });
  });

  it('reads the skills from the description when the post lists none', () => {
    const list = suggestJobs(
      [job('a', { title: 'Reporting Associate', description_text: 'You will build dashboards in Power BI and write SQL queries every day.' })],
      profile({ skills: ['SQL', 'Power BI'] }),
    );
    expect(ids(list)).toEqual(['a']);
    expect(list[0].reasons[0]).toMatchObject({ kind: 'skills' });
  });

  it('never suggests a job for soft skills alone', () => {
    const list = suggestJobs([job('a', { title: 'Sales Executive', required_skills: ['Communication', 'Teamwork'] })], profile({ skills: ['Communication', 'Teamwork'] }));
    expect(list).toEqual([]);
  });

  it('puts a job the person has the experience for before one that asks for far more', () => {
    const p = profile({ goal: 'Data Analyst', years: 1 });
    const list = suggestJobs([job('lead', { experience_min: 8, created_at: '2027-01-03T00:00:00Z' }), job('entry', { experience_min: 0, experience_max: 2 })], p);
    expect(ids(list)).toEqual(['entry', 'lead']);
    expect(list[0].reasons).toContainEqual({ kind: 'experience', years: 1 });
    expect(list[1].reasons.some((r) => r.kind === 'experience')).toBe(false);
  });

  it('leaves out a job far beyond the person’s experience in a city they won’t move to', () => {
    const p = profile({ goal: 'Data Scientist', skills: ['Python', 'SQL'], years: 1, city: 'Pune', relocate: false });
    const far = job('far', { title: 'Senior Data Scientist', location: 'Bengaluru', required_skills: ['Python', 'Machine Learning', 'SQL'], experience_min: 6 });
    expect(suggestJobs([far], p)).toEqual([]);
    // The job they want, in their city or with them open to moving, is still worth a look.
    expect(suggestJobs([far], { ...p, goal: null })).toEqual([]);
    expect(ids(suggestJobs([{ ...far, location: 'Pune' }], p))).toEqual(['far']);
    expect(ids(suggestJobs([far], { ...p, relocate: true }))).toEqual(['far']);
  });

  it('prefers remote jobs and ones in the person’s city (spelled either way)', () => {
    const p = profile({ goal: 'Data Analyst', city: 'Bangalore', relocate: false });
    const list = suggestJobs(
      [
        job('delhi', { location: 'New Delhi', created_at: '2027-01-05T00:00:00Z' }),
        job('blr', { location: 'Bengaluru, Karnataka' }),
        job('remote', { location: null, work_mode: 'remote' }),
      ],
      p,
    );
    // Remote and in their city rank alike; another city they won't move to comes last, though newer.
    expect(ids(list).slice(0, 2).sort()).toEqual(['blr', 'remote']);
    expect(ids(list)[2]).toBe('delhi');
    const why = (id: string) => list.find((s) => s.job.id === id)?.reasons;
    expect(why('remote')).toContainEqual({ kind: 'remote' });
    expect(why('blr')).toContainEqual({ kind: 'city', city: 'Bangalore' });
    expect(why('delhi')?.some((r) => r.kind === 'city')).toBe(false);
  });

  it('names a liked role when the job is like it rather than the goal', () => {
    const p = profile({ goal: 'Data Analyst', roles: [{ title: 'Product Manager', from: 'interest' }] });
    const [s] = suggestJobs([job('pm', { title: 'Associate Product Manager' })], p);
    expect(s.reasons[0]).toEqual({ kind: 'role', role: 'Product Manager' });
  });

  it('leaves out jobs already applied to, keeps saved ones', () => {
    const status = { a: 'applied', b: 'saved', c: 'interview' } as const;
    const list = suggestJobs([job('a'), job('b'), job('c'), job('d')], profile({ goal: 'Data Analyst' }), {
      listed: (id) => status[id as keyof typeof status] ?? null,
    });
    expect(ids(list)).toEqual(['b', 'd']);
  });

  it('shows the newest first between equals, and at most the limit', () => {
    const jobs = Array.from({ length: SUGGESTIONS_LIMIT + 5 }, (_, i) => job(`j${i}`, { created_at: new Date(Date.UTC(2027, 0, 1 + i)).toISOString() }));
    const list = suggestJobs(jobs, profile({ goal: 'Data Analyst' }));
    expect(list).toHaveLength(SUGGESTIONS_LIMIT);
    expect(list[0].job.id).toBe(`j${SUGGESTIONS_LIMIT + 4}`);
    expect(suggestJobs(jobs, profile({ goal: 'Data Analyst' }), { limit: 3 })).toHaveLength(3);
  });

  it('with no limit, every pick, best first: what "Show more" pages through', () => {
    const jobs = Array.from({ length: 250 }, (_, i) => job(`j${i}`, { created_at: new Date(Date.UTC(2027, 0, 1) + i * 60_000).toISOString() }));
    const list = suggestJobs(jobs, profile({ goal: 'Data Analyst' }), { limit: Infinity });
    expect(list).toHaveLength(250);
    expect(list.map((s) => s.job.id).slice(0, 2)).toEqual(['j249', 'j248']);
  });
});

describe('suggestionWhy', () => {
  it('joins names the way people write them', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['SQL'])).toBe('SQL');
    expect(joinNames(['SQL', 'Excel'])).toBe('SQL and Excel');
    expect(joinNames(['SQL', 'Excel', 'Python'])).toBe('SQL, Excel and Python');
  });

  it('says why in one line, at most three reasons', () => {
    expect(
      suggestionWhy([{ kind: 'goal' }, { kind: 'skills', matched: ['SQL', 'Excel'], count: 2 }, { kind: 'city', city: 'Pune' }, { kind: 'remote' }]),
    ).toBe('Matches your goal · You have SQL and Excel · In your city');
    expect(suggestionWhy([{ kind: 'skills', matched: ['SQL', 'Excel'], count: 3 }])).toBe('You have SQL, Excel and 1 more');
    expect(suggestionWhy([{ kind: 'skills', matched: ['SQL', 'Excel'], count: 5 }])).toBe('You have SQL, Excel and 3 more');
    expect(suggestionWhy([{ kind: 'role', role: 'Business Analyst' }, { kind: 'experience', years: 2 }])).toBe('Close to Business Analyst · Fits your 2 years');
    expect(suggestionWhy([{ kind: 'experience', years: 1 }])).toBe('Fits your 1 year');
    expect(suggestionWhy([{ kind: 'experience', years: 0 }])).toBe('Open to freshers');
  });
});
