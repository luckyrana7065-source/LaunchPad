export const SCAN_MESSAGES = [
  'Reading your screenshot…',
  'Finding the job title and company…',
  'Picking out the skills they want…',
  'Checking experience and salary…',
  'Comparing it with your résumé…',
  'Working out your fit…',
] as const;
const SLOW_MESSAGE = 'Long post! Taking a few more seconds…';
const MESSAGE_MS = 3200;
const SLOW_AFTER_MS = 30_000;

/** Which status line to show after `elapsedMs`: cycles through the list, then a "still working" line. */
export function scanMessageAt(elapsedMs: number): string {
  if (elapsedMs >= SLOW_AFTER_MS) return SLOW_MESSAGE;
  return SCAN_MESSAGES[Math.min(SCAN_MESSAGES.length - 1, Math.floor(elapsedMs / MESSAGE_MS))];
}

