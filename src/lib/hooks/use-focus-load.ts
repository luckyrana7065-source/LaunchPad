import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Runs `load` each time the screen is shown and hands the result to `apply`.
 *
 * Only a newer load or the screen really unmounting makes a result stale. Leaving a tab is not
 * unmounting: tab screens stay mounted, so their state must still update (treating "hidden" as
 * "gone" left the Career tab stuck on its celebration). Returns a function to load again (Retry).
 */
export function useFocusLoad<T>(load: () => Promise<T>, apply: (value: T) => void): () => void {
  const generation = useRef(0);
  const alive = useRef(true);
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  }, [apply]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const reload = useCallback(() => {
    const id = ++generation.current;
    load().then((value) => {
      if (alive.current && id === generation.current) applyRef.current(value);
    });
  }, [load]);

  // Also load once when the screen appears, if focus didn't already: a screen shown while the app
  // switches stage (finishing onboarding) can miss its one focus event and never load.
  const ranOnFocus = useRef(false);
  const onFocus = useCallback(() => {
    ranOnFocus.current = true;
    reload();
  }, [reload]);
  useFocusEffect(onFocus);
  useEffect(() => {
    if (!ranOnFocus.current) reload();
    // Only on mount: later loads come from focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return reload;
}

/** False once the component has unmounted, for state updates after an await. */
export function useAlive(): { readonly current: boolean } {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
