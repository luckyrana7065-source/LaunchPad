import { upcomingEvent, type UpcomingEvent } from '@/features/jobs/tracker';
import type { JobListItem } from '@/features/jobs/types';
import type { ResumeListItem } from '@/features/resume/api';

export const RECENT_JOBS = 3;

export type HomeSummary = {
  /** The one thing that needs the person next: an overdue follow-up, or the soonest interview or follow-up. */
  upNext: { job: JobListItem; event: UpcomingEvent } | null;
  /** Interviews and offers are counted apart: an offer is its own, better, news. */
  counts: { jobs: number; applied: number; interviews: number; offers: number };
  recent: JobListItem[];
  /** The main résumé, else the latest edited. */
  mainResume: ResumeListItem | null;
  resumeCount: number;
};

const APPLIED = new Set<JobListItem['trackerStatus']>(['applied', 'assessment', 'interview', 'offer']);

/** Everything Home shows, from the person's jobs and résumés. */
export function summarize(jobs: JobListItem[], resumes: ResumeListItem[], now: Date = new Date()): HomeSummary {
  const withEvents = jobs.flatMap((job) => {
    const event = upcomingEvent(job, now);
    return event ? [{ job, event }] : [];
  });
  // Overdue follow-ups first (they're already late), then whatever comes soonest.
  withEvents.sort((a, b) => Number(b.event.overdue) - Number(a.event.overdue) || Date.parse(a.event.at) - Date.parse(b.event.at));
  const recent = [...jobs].sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0)).slice(0, RECENT_JOBS);
  const latest = [...resumes].sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0));
  return {
    upNext: withEvents[0] ?? null,
    counts: {
      jobs: jobs.length,
      applied: jobs.filter((j) => APPLIED.has(j.trackerStatus)).length,
      interviews: jobs.filter((j) => j.trackerStatus === 'interview').length,
      offers: jobs.filter((j) => j.trackerStatus === 'offer').length,
    },
    recent,
    mainResume: resumes.find((r) => r.is_primary) ?? latest[0] ?? null,
    resumeCount: resumes.length,
  };
}

