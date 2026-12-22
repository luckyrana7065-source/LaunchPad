import * as Notifications from 'expo-notifications';
import { useCallback } from 'react';
import { initReminders, reminderJobId } from './reminders';

initReminders();

// Taps already acted on in this run of the app. The hook keeps returning the last tap for as long as
// the app runs, so without this a later sign-in (maybe another account) would open the job again.
const handled = new Set<string>();

/**
 * The job of a reminder the person tapped and that hasn't been opened yet (native only), and a
 * function to call once it has been opened.
 */
export function useReminderTap(): { jobId: string | null; done: () => void } {
  const response = Notifications.useLastNotificationResponse();
  const key = response ? `${response.notification.request.identifier}@${response.notification.date}` : '';
  const jobId = key && !handled.has(key) ? reminderJobId(response) : null;
  const done = useCallback(() => {
    if (!key) return;
    handled.add(key);
    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      // Older native module: the in-memory set above still stops a repeat.
    }
  }, [key]);
  return { jobId, done };
}
