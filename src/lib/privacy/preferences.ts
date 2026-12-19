import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { z } from 'zod';

/**
 * What the person has agreed to share. Kept on the device only.
 * Both are on by default (owner decision 8, changed 2026-12-19) and carry no personal details;
 * the person can switch either off on the consent screen or in Settings. See docs/observability.md.
 */
export const PrivacyPrefsSchema = z.object({
  crashReports: z.boolean(),
  analytics: z.boolean(),
  /** When the person last chose, or null if they never have. */
  decidedAt: z.string().nullable(),
});
export type PrivacyPrefs = z.infer<typeof PrivacyPrefsSchema>;

export const DEFAULT_PRIVACY_PREFS: PrivacyPrefs = { crashReports: true, analytics: true, decidedAt: null };

const STORAGE_ITEM = 'launchpad.privacy.v1';

let current: PrivacyPrefs = DEFAULT_PRIVACY_PREFS;
let loaded: Promise<PrivacyPrefs> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/** Reads the saved choice once; anything missing or unreadable falls back to the defaults. */
export function loadPrivacyPrefs(): Promise<PrivacyPrefs> {
  loaded ??= AsyncStorage.getItem(STORAGE_ITEM)
    .then((raw) => {
      const parsed = raw ? PrivacyPrefsSchema.safeParse(JSON.parse(raw)) : null;
      current = parsed?.success ? parsed.data : DEFAULT_PRIVACY_PREFS;
      emit();
      return current;
    })
    .catch(() => current);
  return loaded;
}

/** Saves a change and tells everyone listening (the crash and analytics clients, Settings). */
export async function updatePrivacyPrefs(change: Partial<Pick<PrivacyPrefs, 'crashReports' | 'analytics'>>): Promise<PrivacyPrefs> {
  await loadPrivacyPrefs();
  current = { ...current, ...change, decidedAt: new Date().toISOString() };
  emit();
  await AsyncStorage.setItem(STORAGE_ITEM, JSON.stringify(current));
  return current;
}

export function getPrivacyPrefs(): PrivacyPrefs {
  return current;
}

export function subscribePrivacyPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePrivacyPrefs(): PrivacyPrefs {
  return useSyncExternalStore(subscribePrivacyPrefs, getPrivacyPrefs, getPrivacyPrefs);
}

/** Test helper: forget the cached choice. */
export function resetPrivacyPrefsForTests() {
  current = DEFAULT_PRIVACY_PREFS;
  loaded = null;
  listeners.clear();
}
