const done = () => {};

/** Reminders are native-only: on web there is never a tapped one. */
export function useReminderTap(): { jobId: string | null; done: () => void } {
  return { jobId: null, done };
}
