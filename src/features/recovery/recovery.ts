import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetLists } from '@/auth/auth-actions';
import { forgetCatalogs } from '@/lib/store/catalog';

/**
 * A way out of a crash that would come back. The app opens from copies it keeps on the phone, so one
 * it can't cope with would break the same screen, or the whole app, every time. When a crash repeats,
 * the copies go and everything is downloaded again. Drafts and the session are never touched: those
 * are the person's own, and exist nowhere else.
 */
const LAUNCHES = 'launchpad.launches';
const FAILED_LAUNCHES = 2;

let crashes = 0;

/** A screen, or the whole app, failed while drawing. */
export function noteCrash(): void {
  crashes++;
}

/** For "Try again". The first time the same is drawn again; after another crash, from fresh data. */
export async function prepareRetry(): Promise<void> {
  if (crashes > 1) await startFresh();
}

/** Counts a launch, before the copies are read. After two in a row that never worked, they go first. */
export async function guardLaunch(): Promise<void> {
  const failed = Number(await AsyncStorage.getItem(LAUNCHES).catch(() => 0)) || 0;
  AsyncStorage.setItem(LAUNCHES, String(failed + 1)).catch(() => {});
  if (failed >= FAILED_LAUNCHES) await startFresh();
}

/** The app is open and works, or the person left it: either way it didn't crash. */
export function launchWorked(): void {
  AsyncStorage.removeItem(LAUNCHES).catch(() => {});
}

async function startFresh(): Promise<void> {
  await Promise.all([forgetLists(), forgetCatalogs()]);
}

/** For tests. */
export function resetRecovery(): void {
  crashes = 0;
}
