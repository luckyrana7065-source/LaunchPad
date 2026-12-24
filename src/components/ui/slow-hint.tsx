import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSlow } from '@/lib/hooks/use-slow';
import { motion } from '@/theme/tokens';
import { announce } from './announce';
import { Text } from './text';

/** Longer than nearly every load takes; people start to wonder whether it is stuck. */
const SLOW_MS = 8_000;

/** Under a placeholder or spinner: nothing at first, then that it is taking longer than usual, and what may help. */
export function SlowHint({ text, afterMs = SLOW_MS }: { text?: string; afterMs?: number }) {
  const { t } = useTranslation('common');
  const slow = useSlow(afterMs);
  const message = text ?? t('states.slow');
  useEffect(() => {
    if (slow) announce(message);
  }, [slow, message]);
  if (!slow) return null;
  return (
    <Animated.View entering={FadeIn.duration(motion.slow)}>
      <Text variant="bodySmall" muted center accessibilityLiveRegion="polite" testID="slow-hint">
        {message}
      </Text>
    </Animated.View>
  );
}
