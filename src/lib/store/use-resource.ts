import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { Resource, ResourceSnapshot } from './resource';

/**
 * A shared resource for a screen: what is in memory now, loaded (or refreshed when old) each time
 * the screen is shown and each time the app comes back to the foreground while it's shown.
 * `reload` always goes to the server (Try again, pull to refresh).
 */
export function useResource<T>(resource: Resource<T>): ResourceSnapshot<T> & { reload: () => Promise<void> } {
  const snap = useSyncExternalStore(resource.subscribe, resource.snapshot, resource.snapshot);
  const [focused, setFocused] = useState(false);
  // Also load as soon as the screen appears. A screen shown while the app switches stage (finishing
  // onboarding swaps every screen at once) can miss its one focus event, and would otherwise sit on
  // its placeholder until the person left and came back. Loads are shared, so this never doubles one.
  useEffect(() => {
    resource.load().catch(() => {});
  }, [resource]);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      resource.load().catch(() => {});
      return () => setFocused(false);
    }, [resource, setFocused]),
  );
  useEffect(() => {
    if (!focused) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') resource.load().catch(() => {});
    });
    return () => sub.remove();
  }, [focused, resource]);
  const reload = useCallback(
    () =>
      resource.load({ force: true }).then(
        () => undefined,
        () => undefined,
      ),
    [resource],
  );
  return { ...snap, reload };
}
