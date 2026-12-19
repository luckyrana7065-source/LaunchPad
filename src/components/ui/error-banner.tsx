import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

/** Inline error above a form or action. Pass onRetry when trying again can help. */
export function ErrorBanner({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  if (!message) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(motion.base)}
      exiting={FadeOut.duration(motion.fast)}
      style={[styles.box, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.flex}>
        <Text variant="label" color={colors.danger}>
          {message}
        </Text>
      </View>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={spacing.sm} style={styles.retry}>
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
  retry: { minHeight: minTouch - spacing.md * 2, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
