import * as Notifications from 'expo-notifications';
import { initReminders, reminderJobId } from './reminders';

initReminders();

/** The job of the reminder the person last tapped (while the app was open, or to open it). Native only. */
export function useReminderTap(): string | null {
  return reminderJobId(Notifications.useLastNotificationResponse());
}
