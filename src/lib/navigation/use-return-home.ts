import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { shouldReturnHome } from './return-home';

/** Opens Home when the app comes back after a long time in the background. Use once, in the signed-in layout. */
export function useReturnHomeAfterBackground() {
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);
  useEffect(() => {
    let backgroundedAt: number | null = null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundedAt = Date.now();
      else if (state === 'active') {
        if (shouldReturnHome(backgroundedAt, Date.now(), path.current)) router.dismissTo('/(app)/(tabs)');
        backgroundedAt = null;
      }
    });
    return () => sub.remove();
  }, []);
}
