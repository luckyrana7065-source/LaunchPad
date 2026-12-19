import { i18n } from '@/i18n';

/** "Edited just now", "Edited 5 min ago", "Edited yesterday", "Edited 3 Dec". */
export function formatEdited(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const diff = Math.max(0, now.getTime() - t);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return i18n.t('resume:edited.justNow');
  if (min < 60) return i18n.t('resume:edited.minutes', { minutes: min });
  const hours = Math.floor(min / 60);
  if (hours < 24) return i18n.t('resume:edited.hours', { hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return i18n.t('resume:edited.yesterday');
  if (days < 7) return i18n.t('resume:edited.days', { days });
  const d = new Date(t);
  // Dates use the en-IN format in both languages (docs/i18n.md).
  const month = d.toLocaleString('en-IN', { month: 'short' });
  const date = d.getFullYear() === now.getFullYear() ? `${d.getDate()} ${month}` : `${d.getDate()} ${month} ${d.getFullYear()}`;
  return i18n.t('resume:edited.date', { date });
}
