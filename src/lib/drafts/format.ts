import { i18n } from '@/i18n';

/**
 * When a draft was saved, short and local: "4:05 pm" today, "yesterday, 4:05 pm", "18 Dec, 4:05 pm" otherwise.
 * Returns the parts so the caller puts them in a translated sentence.
 */
export type DraftTime = { day: 'today' | 'yesterday' | 'date'; date: string; time: string };

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function draftTime(savedAt: number, now = Date.now()): DraftTime {
  const d = new Date(savedAt);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  const days = Math.round((startOfDay(now) - startOfDay(savedAt)) / 86_400_000);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  const date = d.toLocaleDateString('en-IN', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return { day: days === 0 ? 'today' : days === 1 ? 'yesterday' : 'date', date, time };
}

/** "4:05 pm", "yesterday, 4:05 pm" or "18 Dec, 4:05 pm", in the current language. */
export function draftWhen(savedAt: number, now = Date.now()): string {
  const w = draftTime(savedAt, now);
  return i18n.t(`drafts:when.${w.day}`, { date: w.date, time: w.time });
}
