import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { runQuery } from '@/lib/query';
import { createResource } from '@/lib/store/resource';
import { keepOnPhone } from '@/lib/store/saved';
import { screenPart } from '@/lib/store/screen';
import { supabase } from '@/lib/supabase';
import { BannerSchema, parseClosed, withClosed, type Banner } from './pick';

const CLOSED_KEY = 'banners.closed';
const COLUMNS = 'id, kind, title, body, sponsor, code, link, starts_at, priority';

const readBanners = () => runQuery<Banner[]>(() => supabase.from('banners').select(COLUMNS).order('priority', { ascending: false }).limit(20));

/**
 * Running banners. The database returns only those running now, the same ones to everyone. The last
 * ones are kept for a day, so the banner is there as a screen opens instead of pushing it down later.
 */
export const runningBanners = keepOnPhone('banners', createResource(() => screenPart('banners', readBanners), { name: 'banners' }), z.array(BannerSchema), { maxDays: 1 });

/** Banners closed on this phone. They stay closed; a new banner shows again. */
export const closedBanners = createResource<string[]>(async () => parseClosed(await AsyncStorage.getItem(CLOSED_KEY)), { staleMs: Infinity });

export function closeBanner(id: string): void {
  closedBanners.update((closed) => withClosed(closed, id));
  const closed = closedBanners.snapshot().data;
  // Not saved: it only comes back the next time the app starts.
  if (closed) AsyncStorage.setItem(CLOSED_KEY, JSON.stringify(closed)).catch(() => {});
}
