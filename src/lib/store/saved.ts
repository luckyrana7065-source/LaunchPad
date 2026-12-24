import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import type { Resource } from './resource';

/**
 * Copies of the person's lists on the phone, so the app opens with them at once, offline too, and
 * refreshes them in the background. Each copy says whose it is, and goes when that person signs out
 * or deletes their account. One that is old, damaged or someone else's is deleted, never shown.
 */
const PREFIX = 'launchpad.saved.v1:';
const DAY_MS = 24 * 60 * 60_000;

type Options<T> = {
  /** Drop a copy older than this (default: 30 days). */
  maxDays?: number;
  /** What an earlier value means now (a streak); undefined: nothing any more. */
  asOfNow?: (value: T) => T | undefined;
};

const kept: { key: string; open: (raw: string | null, userId: string) => void }[] = [];
let owner: string | null = null;

/** Whose lists are in memory: copies are saved in their name, and none while nobody is signed in. */
export function setSavedOwner(userId: string | null): void {
  owner = userId;
}

/** Saves a list on the phone each time it loads or changes. */
export function keepOnPhone<T>(name: string, list: Resource<T>, schema: z.ZodType<T>, { maxDays = 30, asOfNow = (v) => v }: Options<T> = {}): Resource<T> {
  const key = PREFIX + name;
  const copy = z.object({ userId: z.string(), at: z.number(), value: schema });
  let saved: T | undefined;

  list.subscribe(() => {
    const { data } = list.snapshot();
    if (data === saved) return;
    saved = data;
    if (data !== undefined && owner) AsyncStorage.setItem(key, JSON.stringify({ userId: owner, at: Date.now(), value: data })).catch(() => {});
  });

  kept.push({
    key,
    open(raw, userId) {
      if (raw === null) return;
      const { data } = copy.safeParse(parseJson(raw));
      const usable = data && data.userId === userId && Date.now() - data.at < maxDays * DAY_MS;
      const value = usable ? asOfNow(data.value) : undefined;
      if (value === undefined) {
        AsyncStorage.removeItem(key).catch(() => {});
        return;
      }
      saved = value;
      list.restore(value);
    },
  });
  return list;
}

/**
 * Reads this person's copies. The function it gives puts them in place: called only once it is sure
 * that this is still the person using the app.
 */
export async function readSaved(userId: string): Promise<() => void> {
  const raw = new Map(await AsyncStorage.multiGet(kept.map((k) => k.key)));
  return () => kept.forEach((k) => k.open(raw.get(k.key) ?? null, userId));
}

/** Signed out, or the account is deleted: every copy goes, also of a list that wasn't loaded this time. */
export async function removeSaved(): Promise<void> {
  await AsyncStorage.multiRemove(kept.map((k) => k.key)).catch(() => {});
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
