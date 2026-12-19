import { AppState, Platform } from 'react-native';

/**
 * Light network signals without a native module. The app has no NetInfo: an offline save is detected
 * from the failed request itself (`isNetworkError`). This adds the moments worth trying again:
 * the browser's "online" event on web, and the app coming back to the foreground on phones.
 */

/** True only when the browser says it is offline. Phones return false: we learn it from a failed request. */
export function isKnownOffline(): boolean {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Calls `cb` when the connection may be back. Returns an unsubscribe function. */
export function onMaybeOnline(cb: () => void): () => void {
  const app = AppState.addEventListener('change', (s) => {
    if (s === 'active') cb();
  });
  const web = Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (web) window.addEventListener('online', cb);
  return () => {
    app.remove();
    if (web) window.removeEventListener('online', cb);
  };
}

/** Wait before automatic retry number `n` (0-based) while offline: 5 s, 10 s, 20 s, then every 30 s. */
export function offlineRetryDelay(n: number): number {
  return Math.min(30_000, 5_000 * 2 ** Math.max(0, n));
}
