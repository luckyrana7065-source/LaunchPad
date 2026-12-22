import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';
import type { Resource, ResourceSnapshot } from './resource';

/**
 * A shared resource for a screen: what is in memory now, loaded (or refreshed when old) each time
 * the screen is shown. `reload` always goes to the server (Try again, pull to refresh).
 */
export function useResource<T>(resource: Resource<T>): ResourceSnapshot<T> & { reload: () => Promise<void> } {
  const snap = useSyncExternalStore(resource.subscribe, resource.snapshot, resource.snapshot);
  useFocusEffect(
    useCallback(() => {
      resource.load().catch(() => {});
    }, [resource]),
  );
  const reload = useCallback(() => resource.load({ force: true }).then(
    () => undefined,
    () => undefined,
  ), [resource]);
  return { ...snap, reload };
}
