import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { i18n } from '@/i18n';
import { jobReminderPrefix, planReminders, REMINDER_PREFIX, type PlannedReminder, type ReminderJob } from './reminder-plan';

// Follow-up and interview reminders are local notifications, scheduled on the phone: no push
// server, and nothing about the job leaves the device. They work in Expo Go and dev builds;
// on web they are skipped.

const CHANNEL_ID = 'reminders';
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

export type ReminderPermission = 'granted' | 'denied' | 'unsupported';

let handlerSet = false;
/** Show reminders while the app is open too. Called once at start-up. */
export function initReminders(): void {
  if (!supported || handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: i18n.t('jobs:reminders.channel'),
    importance: AndroidImportance.HIGH,
  });
}

/** Current permission, asking only when `ask` is set (when the person has just set a date). */
export async function reminderPermission(ask: boolean): Promise<ReminderPermission> {
  if (!supported) return 'unsupported';
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (!ask || !current.canAskAgain) return 'denied';
    return (await Notifications.requestPermissionsAsync()).granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/**
 * Makes the scheduled reminders match the plan. `jobId` limits the change to one job (after
 * editing it); without it, every job reminder is reconciled (after loading the whole list).
 * Ids carry their time, so only new or removed reminders are touched. Never throws.
 */
async function reconcile(plan: PlannedReminder[], jobId?: string): Promise<void> {
  const scope = jobId ? jobReminderPrefix(jobId) : REMINDER_PREFIX;
  const scheduled = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(scope));
  const wanted = new Map(plan.filter((p) => p.id.startsWith(scope)).map((p) => [p.id, p]));
  await Promise.all(scheduled.filter((id) => !wanted.has(id)).map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  const missing = [...wanted.values()].filter((p) => !scheduled.includes(p.id));
  if (missing.length > 0) await ensureChannel();
  for (const p of missing) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, data: { jobId: p.jobId } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL_ID },
    });
  }
}

/** After loading the tracker: every open application's reminders, if permission was already given. */
export async function syncAllReminders(jobs: ReminderJob[], now: Date = new Date()): Promise<void> {
  if ((await reminderPermission(false)) !== 'granted') return;
  try {
    await reconcile(planReminders(jobs, now));
  } catch {
    // Reminders are a nicety: a failure must never break the tracker.
  }
}

/**
 * After editing one job. Asks for permission when the job now has something to remind about
 * (`ask`), so the prompt comes right after the person sets a date. Returns the permission.
 */
export async function syncJobReminders(job: ReminderJob, opts: { ask: boolean }, now: Date = new Date()): Promise<ReminderPermission> {
  const plan = planReminders([job], now);
  const permission = await reminderPermission(opts.ask && plan.length > 0);
  if (permission !== 'granted') return permission;
  try {
    await reconcile(plan, job.jobId);
  } catch {
    // As above.
  }
  return permission;
}

/** After removing a job: none of its reminders may fire. Never asks for permission or throws. */
export async function clearJobReminders(jobId: string): Promise<void> {
  if (!supported) return;
  try {
    await reconcile([], jobId);
  } catch {
    // As above.
  }
}

/** On sign-out: this account's reminders must not fire for the next person on the phone. */
export async function clearAllReminders(): Promise<void> {
  if (!supported) return;
  try {
    const ids = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(REMINDER_PREFIX));
    await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  } catch {
    // Nothing more to do.
  }
}

/** The job a tapped reminder belongs to, if it is one of ours. */
export function reminderJobId(response: Notifications.NotificationResponse | null | undefined): string | null {
  const id = response?.notification.request.identifier ?? '';
  const jobId = response?.notification.request.content.data?.jobId;
  return id.startsWith(REMINDER_PREFIX) && typeof jobId === 'string' ? jobId : null;
}
