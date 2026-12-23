import { EMPTY_RESUME, type ResumeRow } from '@contracts/resume.ts';
import type { JobListItem } from '@/features/jobs/types';
import { summarize } from './summary';

const now = new Date('2026-12-22T10:00:00');

function job(id: string, over: Partial<JobListItem> = {}): JobListItem {
  return {
    jobId: id,
    title: `Job ${id}`,
    company: null,
    location: null,
    fitScore: 60,
    fitVersion: 2,
    trackerStatus: 'saved',
    addedAt: '2026-12-01T10:00:00Z',
    appliedAt: null,
    nextFollowupAt: null,
    interviewDates: [],
    deadline: null,
    hasAppliedResume: false,
    ...over,
  };
}

function resume(id: string, over: Partial<ResumeRow> = {}): ResumeRow {
  return {
    id,
    user_id: 'u',
    title: id,
    template: 'classic',
    content: EMPTY_RESUME,
    target_role_id: null,
    target_job_id: null,
    ats_score: null,
    is_primary: false,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...over,
  };
}

describe('summarize', () => {
  it('is empty for a new person', () => {
    expect(summarize([], [], now)).toEqual({ upNext: null, counts: { jobs: 0, applied: 0, interviews: 0, offers: 0 }, recent: [], mainResume: null, resumeCount: 0 });
  });

  it('puts an overdue follow-up ahead of an interview later today', () => {
    const s = summarize(
      [
        job('a', { trackerStatus: 'interview', interviewDates: ['2026-12-22T15:00:00'] }),
        job('b', { trackerStatus: 'applied', nextFollowupAt: '2026-12-20T09:00:00' }),
      ],
      [],
      now,
    );
    expect(s.upNext?.job.jobId).toBe('b');
    expect(s.upNext?.event.overdue).toBe(true);
  });

  it('picks the soonest event and ignores closed applications', () => {
    const s = summarize(
      [
        job('a', { trackerStatus: 'applied', nextFollowupAt: '2026-12-28T09:00:00' }),
        job('b', { trackerStatus: 'interview', interviewDates: ['2026-12-23T11:00:00'] }),
        job('c', { trackerStatus: 'rejected', interviewDates: ['2026-12-22T12:00:00'] }),
      ],
      [],
      now,
    );
    expect(s.upNext?.job.jobId).toBe('b');
  });

  it('counts the search and lists the newest jobs first', () => {
    const s = summarize(
      [
        job('a', { addedAt: '2026-12-10T00:00:00Z' }),
        job('b', { trackerStatus: 'applied', addedAt: '2026-12-21T00:00:00Z' }),
        job('c', { trackerStatus: 'interview', addedAt: '2026-12-15T00:00:00Z' }),
        job('d', { trackerStatus: 'offer', addedAt: '2026-12-05T00:00:00Z' }),
        job('e', { trackerStatus: 'rejected', addedAt: '2026-12-01T00:00:00Z' }),
      ],
      [],
      now,
    );
    expect(s.counts).toEqual({ jobs: 5, applied: 3, interviews: 1, offers: 1 });
    expect(s.recent.map((j) => j.jobId)).toEqual(['b', 'c', 'a']);
  });

  it('shows the main résumé, else the latest edited', () => {
    const older = resume('older', { updated_at: '2026-12-02T00:00:00Z' });
    const newer = resume('newer', { updated_at: '2026-12-20T00:00:00Z' });
    expect(summarize([], [older, newer], now).mainResume?.id).toBe('newer');
    expect(summarize([], [resume('main', { is_primary: true }), newer], now).mainResume?.id).toBe('main');
    expect(summarize([], [older, newer], now).resumeCount).toBe(2);
  });
});
