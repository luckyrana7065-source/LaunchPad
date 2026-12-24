import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/**
 * Android's back button does nothing while `blocked`. The other half of `gestureEnabled: false`, which
 * only stops the swipe back on iOS. Always leave another way out on the screen, such as Cancel.
 */
export function useBlockBack(blocked: boolean) {
  useEffect(() => {
    if (!blocked) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [blocked]);
}
