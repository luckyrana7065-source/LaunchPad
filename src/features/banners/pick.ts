/** An advertisement or a coupon, written by the owner in the `banners` table (docs/banners.md). */
export type Banner = {
  id: string;
  kind: 'ad' | 'offer';
  title: string;
  body: string | null;
  sponsor: string | null;
  code: string | null;
  link: string | null;
  starts_at: string;
  priority: number;
};

/**
 * The one banner to show: not closed by this person, highest priority, then newest. The database
 * sends only the ones running now, so the phone's clock (which can be wrong) is never asked.
 */
export function pickBanner(banners: readonly Banner[], closed: readonly string[]): Banner | null {
  const open = banners.filter((b) => !closed.includes(b.id));
  open.sort((a, b) => b.priority - a.priority || Date.parse(b.starts_at) - Date.parse(a.starts_at) || a.id.localeCompare(b.id));
  return open[0] ?? null;
}

/** Closed banners to remember, newest last. Only recent ones matter: old banners have ended. */
export const CLOSED_LIMIT = 50;
export function withClosed(closed: readonly string[], id: string): string[] {
  return [...closed.filter((c) => c !== id), id].slice(-CLOSED_LIMIT);
}

/** What was saved on the phone, or an empty list if it is missing or damaged. */
export function parseClosed(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}
