import { updateApplication } from '@/features/jobs/api';
import { addDays, atTime, DEFAULT_FOLLOW_UP_HOUR } from '@/features/jobs/dates';
import { toReminderJob } from '@/features/jobs/reminder-plan';
import { syncJobReminders } from '@/features/jobs/reminders';

export type FollowUpAction = 'done' | 'later';
const LATER_DAYS = 7;

/** Answers a due follow-up from Home: cleared, or asked again in a week. The shared list and the phone's reminder follow. */
export async function answerFollowUp(jobId: string, action: FollowUpAction, now: Date = new Date()): Promise<void> {
  const nextFollowupAt = action === 'done' ? null : atTime(addDays(now, LATER_DAYS), DEFAULT_FOLLOW_UP_HOUR).toISOString();
  const detail = await updateApplication(jobId, { nextFollowupAt });
  await syncJobReminders(toReminderJob(detail), { ask: false }, now);
}
