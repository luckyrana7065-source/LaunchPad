import * as Notifications from 'expo-notifications';
import { clearAllReminders, clearJobReminders, reminderJobId, syncAllReminders, syncJobReminders } from './reminders';
import type { ReminderJob } from './reminder-plan';

const scheduled = (Notifications as unknown as { __scheduled: Map<string, unknown> }).__scheduled;
const NOW = new Date(2026, 11, 22, 14, 0);
const job = (jobId: string, day: number): ReminderJob => ({
  jobId,
  title: 'Data Analyst',
  company: null,
  trackerStatus: 'applied',
  nextFollowupAt: new Date(2026, 11, day, 10).toISOString(),
  interviewDates: [], deadline: null,
});

beforeEach(() => {
  scheduled.clear();
  scheduled.set('someone-else', {});
  jest.clearAllMocks();
});

describe('reminders', () => {
  it('clears one removed job’s reminders and keeps the rest', async () => {
    await syncAllReminders([job('a', 28), job('b', 29)], NOW);
    await clearJobReminders('a');
    const ids = [...scheduled.keys()];
    expect(ids.some((k) => k.startsWith('job:a:'))).toBe(false);
    expect(ids.some((k) => k.startsWith('job:b:'))).toBe(true);
    expect(ids).toContain('someone-else');
  });

  it('schedules what is missing and cancels what changed, leaving other notifications alone', async () => {
    await syncAllReminders([job('a', 28), job('b', 29)], NOW);
    expect([...scheduled.keys()].filter((k) => k.startsWith('job:'))).toHaveLength(2);
    await syncJobReminders(job('a', 30), { ask: true }, NOW);
    const ids = [...scheduled.keys()];
    expect(ids).toContain(`job:a:fu:${new Date(2026, 11, 30, 10).getTime()}`);
    expect(ids).not.toContain(`job:a:fu:${new Date(2026, 11, 28, 10).getTime()}`);
    expect(ids).toContain(`job:b:fu:${new Date(2026, 11, 29, 10).getTime()}`);
    expect(ids).toContain('someone-else');
    await clearAllReminders();
    expect([...scheduled.keys()]).toEqual(['someone-else']);
  });

  it('asks for permission only after a date is set, and never on list load', async () => {
    const perms = Notifications.getPermissionsAsync as jest.Mock;
    perms.mockResolvedValue({ granted: false, canAskAgain: true });
    await syncAllReminders([job('a', 28)], NOW);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    expect(await syncJobReminders(job('a', 28), { ask: true }, NOW)).toBe('denied');
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect([...scheduled.keys()]).toEqual(['someone-else']);
    perms.mockResolvedValue({ granted: true, canAskAgain: true });
  });

  it('reads the job from a tapped reminder, and ignores other notifications', () => {
    const response = (identifier: string, data: Record<string, unknown>) =>
      ({ notification: { request: { identifier, content: { data } } } }) as unknown as Notifications.NotificationResponse;
    expect(reminderJobId(response('job:a:fu:1', { jobId: 'a' }))).toBe('a');
    expect(reminderJobId(response('other', { jobId: 'a' }))).toBeNull();
    expect(reminderJobId(null)).toBeNull();
  });
});
