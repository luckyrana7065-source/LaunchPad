import type { ResumeTemplate } from '@contracts/resume.ts';

export const TEMPLATE_INFO: Record<ResumeTemplate, { label: string; blurb: string }> = {
  classic: { label: 'Classic', blurb: 'Timeless serif, centred name' },
  modern: { label: 'Modern', blurb: 'Clean sans-serif, indigo headings' },
  compact: { label: 'Compact', blurb: 'Fits more on one page' },
};

/** "Edited just now", "Edited 5 min ago", "Edited yesterday", "Edited 3 Dec". */
export function formatEdited(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const diff = Math.max(0, now.getTime() - t);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'Edited just now';
  if (min < 60) return `Edited ${min} min ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `Edited ${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Edited yesterday';
  if (days < 7) return `Edited ${days} days ago`;
  const d = new Date(t);
  const month = d.toLocaleString('en-IN', { month: 'short' });
  return d.getFullYear() === now.getFullYear() ? `Edited ${d.getDate()} ${month}` : `Edited ${d.getDate()} ${month} ${d.getFullYear()}`;
}
