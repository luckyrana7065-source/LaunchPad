import { i18n } from '@/i18n';
import { atTime, formatTime } from './dates';
import { CLOSED_STAGES } from './tracker';
import type { TrackerStatus } from './types';

export type ReminderJob = {
  jobId: string;
  title: string;
  company: string | null;
  trackerStatus: TrackerStatus;
  nextFollowupAt: string | null;
  interviewDates: string[];
};

export type PlannedReminder = { id: string; jobId: string; at: Date; title: string; body: string };

/** iOS keeps at most 64 pending local notifications per app; stay under it. */
export const MAX_REMINDERS = 60;
/** Evening-before reminder for an interview. */
const EVE_HOUR = 19;
/** Lead time for the "starting soon" reminder. */
const SOON_MS = 60 * 60_000;
/** Don't send the evening-before reminder when it would come less than this before the interview. */
const MIN_EVE_LEAD_MS = 3 * 60 * 60_000;

/** Reminders are ours when their id starts with this; the rest of the id names the job and the time. */
export const REMINDER_PREFIX = 'job:';
export const jobReminderPrefix = (jobId: string) => `${REMINDER_PREFIX}${jobId}:`;

/**
 * The local notifications that should exist for these jobs: one at each follow-up time, and two
 * per interview (the evening before, and an hour before). Ids carry the time, so a changed date
 * gets a new id and the old reminder is cancelled. Closed applications and past times get none.
 */
export function planReminders(jobs: ReminderJob[], now: Date = new Date()): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  const future = (d: Date) => d.getTime() > now.getTime();
  for (const job of jobs) {
    if (CLOSED_STAGES.includes(job.trackerStatus)) continue;
    const where = job.company ? i18n.t('jobs:reminders.atCompany', { title: job.title, company: job.company }) : job.title;
    const prefix = jobReminderPrefix(job.jobId);
    const followup = job.nextFollowupAt ? new Date(job.nextFollowupAt) : null;
    if (followup && Number.isFinite(followup.getTime()) && future(followup)) {
      out.push({
        id: `${prefix}fu:${followup.getTime()}`,
        jobId: job.jobId,
        at: followup,
        title: i18n.t('jobs:reminders.followupTitle'),
        body: i18n.t('jobs:reminders.followupBody', { where }),
      });
    }
    for (const iso of job.interviewDates) {
      const at = new Date(iso);
      if (!Number.isFinite(at.getTime())) continue;
      const time = formatTime(at);
      const eve = atTime(new Date(at.getFullYear(), at.getMonth(), at.getDate() - 1), EVE_HOUR);
      if (future(eve) && at.getTime() - eve.getTime() >= MIN_EVE_LEAD_MS) {
        out.push({
          id: `${prefix}iv:${at.getTime()}:eve`,
          jobId: job.jobId,
          at: eve,
          title: i18n.t('jobs:reminders.interviewTomorrowTitle', { time }),
          body: i18n.t('jobs:reminders.interviewTomorrowBody', { where }),
        });
      }
      const soon = new Date(at.getTime() - SOON_MS);
      if (future(soon)) {
        out.push({
          id: `${prefix}iv:${at.getTime()}:soon`,
          jobId: job.jobId,
          at: soon,
          title: i18n.t('jobs:reminders.interviewSoonTitle', { time }),
          body: i18n.t('jobs:reminders.interviewSoonBody', { where }),
        });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_REMINDERS);
}
