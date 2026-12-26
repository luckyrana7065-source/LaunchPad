import { filterJobs, groupByStage, matchesQuery, stageCounts, upcomingEvent } from './tracker';
import type { JobListItem } from './types';

const NOW = new Date('2026-12-22T09:00:00Z');

const job = (over: Partial<JobListItem>): JobListItem => ({
  jobId: 'j',
  title: 'Data Analyst',
  company: 'Acme',
  location: 'Pune',
  fitScore: 70,
  fitVersion: 2,
  fitUnlocked: true,
  trackerStatus: 'saved',
  addedAt: '2026-12-01T00:00:00Z',
  appliedAt: null,
  nextFollowupAt: null,
  interviewDates: [],
  deadline: null,
  hasAppliedResume: false,
  ...over,
});

describe('search and filters', () => {
  it('matches every word across title, company and location, ignoring case and accents', () => {
    expect(matchesQuery(job({}), 'analyst pune')).toBe(true);
    expect(matchesQuery(job({ company: 'Café Coffee Day' }), 'cafe')).toBe(true);
    expect(matchesQuery(job({}), 'analyst mumbai')).toBe(false);
    expect(matchesQuery(job({}), '   ')).toBe(true);
  });

  it('filters by stage and counts every stage', () => {
    const items = [job({ jobId: 'a' }), job({ jobId: 'b', trackerStatus: 'interview' }), job({ jobId: 'c', trackerStatus: 'interview', title: 'Designer' })];
    expect(filterJobs(items, { query: '', stage: 'interview' }).map((i) => i.jobId)).toEqual(['b', 'c']);
    expect(filterJobs(items, { query: 'design', stage: 'all' }).map((i) => i.jobId)).toEqual(['c']);
    const counts = stageCounts(items);
    expect([counts.all, counts.saved, counts.interview, counts.offer]).toEqual([3, 1, 2, 0]);
  });
});

describe('upcomingEvent', () => {
  it('picks the soonest of the next interview and the follow-up', () => {
    const e = upcomingEvent(job({ trackerStatus: 'interview', interviewDates: ['2026-12-20T10:00:00Z', '2026-12-28T10:00:00Z'], nextFollowupAt: '2026-12-30T04:30:00Z' }), NOW);
    expect(e).toEqual({ kind: 'interview', at: '2026-12-28T10:00:00.000Z', overdue: false });
  });

  it('flags a follow-up whose day has passed, and ignores closed applications', () => {
    expect(upcomingEvent(job({ trackerStatus: 'applied', nextFollowupAt: '2026-12-10T04:30:00Z' }), NOW)?.overdue).toBe(true);
    expect(upcomingEvent(job({ trackerStatus: 'rejected', nextFollowupAt: '2026-12-30T04:30:00Z' }), NOW)).toBeNull();
    expect(upcomingEvent(job({}), NOW)).toBeNull();
  });
});

describe('deadlines', () => {
  const kind = (over: Partial<JobListItem>) => upcomingEvent(job(over), NOW)?.kind ?? null;

  it('counts until the end of the last day, and only while the job is saved', () => {
    expect(upcomingEvent(job({ deadline: '2026-12-24' }), NOW)).toEqual({ kind: 'deadline', at: new Date(2026, 11, 24, 23, 59).toISOString(), overdue: false });
    expect(kind({ deadline: '2026-12-22' })).toBe('deadline');
    expect(kind({ deadline: '2026-12-20' })).toBeNull();
    expect(kind({ deadline: '2026-12-24', trackerStatus: 'applied' })).toBeNull();
    expect(kind({ deadline: '2026-02-31' })).toBeNull();
  });

  it('puts the saved job closing first at the top of its column', () => {
    const groups = groupByStage([job({ jobId: 'new', addedAt: '2026-12-21T00:00:00Z' }), job({ jobId: 'later', deadline: '2027-01-10' }), job({ jobId: 'soon', deadline: '2026-12-24' })], NOW);
    expect(groups.saved.map((j) => j.jobId)).toEqual(['soon', 'later', 'new']);
  });
});

describe('groupByStage', () => {
  it('gives every stage a column, with the most urgent job first', () => {
    const groups = groupByStage(
      [
        job({ jobId: 'quiet', trackerStatus: 'applied', addedAt: '2026-12-21T00:00:00Z' }),
        job({ jobId: 'due', trackerStatus: 'applied', nextFollowupAt: '2026-12-23T04:30:00Z' }),
      ],
      NOW,
    );
    expect(Object.keys(groups)).toEqual(['saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn']);
    expect(groups.applied.map((j) => j.jobId)).toEqual(['due', 'quiet']);
    expect(groups.offer).toEqual([]);
  });
});
