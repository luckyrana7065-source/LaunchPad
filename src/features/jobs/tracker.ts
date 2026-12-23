import { endOfDay } from './dates';
import { TRACKER_STATUSES, type JobListItem, type TrackerStatus } from './types';

/** The board's columns, in pipeline order. */
export const BOARD_STAGES = TRACKER_STATUSES;
/** Finished applications: no reminders, and sorted last within the list. */
export const CLOSED_STAGES: readonly TrackerStatus[] = ['rejected', 'withdrawn'];

export type StageFilter = TrackerStatus | 'all';

/** Lowercase, accents removed ("Café" → "cafe"), for forgiving search. */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Every word of the query appears in the title, company or location. */
export function matchesQuery(item: JobListItem, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = fold([item.title, item.company ?? '', item.location ?? ''].join(' '));
  return words.every((w) => hay.includes(w));
}

export function filterJobs(items: JobListItem[], opts: { query: string; stage: StageFilter }): JobListItem[] {
  return items.filter((i) => (opts.stage === 'all' || i.trackerStatus === opts.stage) && matchesQuery(i, opts.query));
}

/** How many jobs are in each stage, plus 'all'. */
export function stageCounts(items: JobListItem[]): Record<StageFilter, number> {
  const counts = Object.fromEntries([['all', items.length], ...TRACKER_STATUSES.map((s) => [s, 0])]) as Record<StageFilter, number>;
  for (const i of items) counts[i.trackerStatus] += 1;
  return counts;
}

export type UpcomingEvent = { kind: 'interview' | 'followup' | 'deadline'; at: string; overdue: boolean };

/**
 * What needs the person next on an open application: the soonest interview still to come, or the
 * follow-up (overdue once its day has passed), or the last day to apply while it's only saved. null for closed applications or nothing scheduled.
 */
export function upcomingEvent(item: Pick<JobListItem, 'trackerStatus' | 'interviewDates' | 'nextFollowupAt' | 'deadline'>, now: Date = new Date()): UpcomingEvent | null {
  if (CLOSED_STAGES.includes(item.trackerStatus)) return null;
  const nowMs = now.getTime();
  const events: UpcomingEvent[] = [];
  const interview = item.interviewDates.map(Date.parse).filter((t) => Number.isFinite(t) && t >= nowMs - 3_600_000).sort((a, b) => a - b)[0];
  if (interview !== undefined) events.push({ kind: 'interview', at: new Date(interview).toISOString(), overdue: false });
  const followup = item.nextFollowupAt ? Date.parse(item.nextFollowupAt) : NaN;
  if (Number.isFinite(followup)) {
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    events.push({ kind: 'followup', at: new Date(followup).toISOString(), overdue: followup < startToday });
  }
  // A deadline that has passed asks nothing of anyone, so it isn't an event.
  const deadline = item.trackerStatus === 'saved' ? endOfDay(item.deadline) : null;
  if (deadline && deadline.getTime() >= nowMs) events.push({ kind: 'deadline', at: deadline.toISOString(), overdue: false });
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] ?? null;
}

/** Soonest event first, then newest added. Keeps the job that needs attention at the top of its column. */
export function byUrgency(now: Date = new Date()) {
  return (a: JobListItem, b: JobListItem) => {
    const ea = upcomingEvent(a, now);
    const eb = upcomingEvent(b, now);
    if (ea && eb) return Date.parse(ea.at) - Date.parse(eb.at);
    if (ea || eb) return ea ? -1 : 1;
    return (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0);
  };
}

/** Board columns: every stage, each sorted by urgency. */
export function groupByStage(items: JobListItem[], now: Date = new Date()): Record<TrackerStatus, JobListItem[]> {
  const groups = Object.fromEntries(BOARD_STAGES.map((s) => [s, [] as JobListItem[]])) as Record<TrackerStatus, JobListItem[]>;
  for (const i of items) groups[i.trackerStatus].push(i);
  const sort = byUrgency(now);
  for (const s of BOARD_STAGES) groups[s].sort(sort);
  return groups;
}
