import { i18n } from '@/i18n';

/** The rotating status lines, in order (keys under jobs:progress.steps). */
export const SCAN_STEPS = ['reading', 'title', 'skills', 'details', 'compare', 'fit'] as const;
const MESSAGE_MS = 3200;
const SLOW_AFTER_MS = 30_000;

/** Which status line to show after `elapsedMs`: cycles through the list, then a "still working" line. */
export function scanMessageAt(elapsedMs: number, source: 'screenshots' | 'text' = 'screenshots'): string {
  if (elapsedMs >= SLOW_AFTER_MS) return i18n.t('jobs:progress.slow');
  const step = SCAN_STEPS[Math.min(SCAN_STEPS.length - 1, Math.floor(elapsedMs / MESSAGE_MS))];
  return i18n.t(step === 'reading' && source === 'text' ? 'jobs:progress.steps.readingText' : `jobs:progress.steps.${step}`);
}
