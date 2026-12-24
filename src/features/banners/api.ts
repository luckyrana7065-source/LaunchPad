import AsyncStorage from '@react-native-async-storage/async-storage';
import { withRetry } from '@/lib/retry';
import { createResource } from '@/lib/store/resource';
import { supabase } from '@/lib/supabase';
import { parseClosed, withClosed, type Banner } from './pick';

const CLOSED_KEY = 'banners.closed';
const FIVE_MINUTES = 5 * 60_000;

/** Running banners. The database returns only those running now, the same ones to everyone. */
export const runningBanners = createResource<Banner[]>(
  () =>
    withRetry(async () => {
      const { data, error } = await supabase
        .from('banners')
        .select('id, kind, title, body, sponsor, code, link, starts_at, priority')
        .order('priority', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as Banner[];
    }),
  { staleMs: FIVE_MINUTES, name: 'banners' },
);

/** Banners closed on this phone. They stay closed; a new banner shows again. */
export const closedBanners = createResource<string[]>(async () => parseClosed(await AsyncStorage.getItem(CLOSED_KEY)), { staleMs: Infinity });

export function closeBanner(id: string): void {
  closedBanners.update((closed) => withClosed(closed, id));
  const closed = closedBanners.snapshot().data;
  // Not saved: it only comes back the next time the app starts.
  if (closed) AsyncStorage.setItem(CLOSED_KEY, JSON.stringify(closed)).catch(() => {});
}
