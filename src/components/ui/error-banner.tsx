import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { announce } from './announce';
import { haptic } from './haptics';
import { Text } from './text';

// The retry label is one line of `label` text (20pt); hitSlop brings it to 44pt.
const RETRY_SLOP = (minTouch - 20) / 2;

/** Inline error above a form or action. Pass onRetry when trying again can help. */
export function ErrorBanner({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  useEffect(() => announce(message), [message]);
  if (!message) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(motion.base)}
      exiting={FadeOut.duration(motion.fast)}
      style={[styles.box, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Ionicons name="alert-circle" size={iconSize.md} color={colors.danger} />
      </View>
      <View style={styles.flex} accessibilityRole="alert" accessibilityLiveRegion="assertive">
        <Text variant="label" color={colors.danger}>
          {message}
        </Text>
      </View>
      {onRetry ? (
        <Pressable
          onPress={() => {
            haptic.tap();
            onRetry();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('actions.retry')}
          hitSlop={{ top: RETRY_SLOP, bottom: RETRY_SLOP, left: spacing.sm, right: spacing.sm }}
          style={({ pressed }) => [styles.retry, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text variant="label" color={colors.danger} style={styles.underline}>
            {t('actions.retry')}
          </Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  retry: { justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
