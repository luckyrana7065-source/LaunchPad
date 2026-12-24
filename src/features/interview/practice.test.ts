import type { JobListItem, TrackerStatus } from '@/features/jobs/types';
import { colorIndex, initials, MAX_JOBS, practiceJobs, roundStages } from './practice';

const job = (jobId: string, trackerStatus: TrackerStatus, addedAt = '2026-12-01T00:00:00Z') => ({ jobId, trackerStatus, addedAt }) as JobListItem;
const ids = (list: JobListItem[]) => list.map((j) => j.jobId);

describe('practiceJobs', () => {
  const jobs = [job('old', 'saved'), job('new', 'applied', '2026-12-20T00:00:00Z'), job('test', 'assessment'), job('talk', 'interview'), job('won', 'offer'), job('no', 'rejected')];

  it('puts interviews first, then the newest, and leaves out finished applications', () => {
    expect(ids(practiceJobs(jobs))).toEqual(['talk', 'test', 'new', 'old']);
  });

  it('starts with the job the tab was opened for, even a finished one', () => {
    expect(ids(practiceJobs(jobs, 'old'))[0]).toBe('old');
    expect(ids(practiceJobs(jobs, 'no'))).toEqual(['no', 'talk', 'test', 'new', 'old']);
    expect(ids(practiceJobs(jobs, 'gone'))).toEqual(['talk', 'test', 'new', 'old']);
  });

  it('never cuts off the wanted job', () => {
    const many = Array.from({ length: 20 }, (_, i) => job(`j${i}`, 'interview'));
    expect(practiceJobs([...many, job('mine', 'saved')], 'mine')).toHaveLength(MAX_JOBS);
    expect(ids(practiceJobs([...many, job('mine', 'saved')], 'mine'))[0]).toBe('mine');
  });
});

describe('initials', () => {
  it.each([
    ['Acme Analytics', 'AA'],
    ['Zomato', 'ZO'],
    ['  tata consultancy services ', 'TC'],
    ['L&T', 'LT'],
    ['3M', '3M'],
    ['टाटा मोटर्स', 'टम'],
    ['—', ''],
  ])('%s → %s', (name, out) => expect(initials(name)).toBe(out));
});

describe('colorIndex', () => {
  it('stays the same for a company however it is written', () => {
    expect(colorIndex('Acme')).toBe(colorIndex(' ACME '));
    expect(colorIndex('Acme')).toBeGreaterThanOrEqual(0);
  });
});

describe('roundStages', () => {
  it('adds up to the questions asked', () => {
    expect(roundStages(3)).toEqual([
      { category: 'hr', count: 1 },
      { category: 'behavioural', count: 1 },
      { category: 'role', count: 1 },
    ]);
    expect(roundStages(5).reduce((n, s) => n + s.count, 0)).toBe(5);
  });
});
