import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import type { useResource } from '@/lib/store/use-resource';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';
import { Text } from './text';

// One line of `label` text (20pt); the slop brings it to 44pt.
const SLOP = { top: (minTouch - 20) / 2, bottom: (minTouch - 20) / 2, left: spacing.sm, right: spacing.sm };

/**
 * What the phone has is on screen, but the server couldn't be asked for anything newer. Calmer than
 * an error: everything can still be read and opened. Shows nothing for a list that has no copy
 * (that needs an ErrorState) or that is up to date.
 */
export function RefreshFailed({ lists }: { lists: ReturnType<typeof useResource<unknown>>[] }) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  const failed = lists.filter((l) => l.data !== undefined && l.error !== undefined);
  if (failed.length === 0) return null;
  const trying = failed.some((l) => l.loading);
  return (
    <Animated.View
      entering={FadeInDown.duration(motion.base)}
      exiting={FadeOut.duration(motion.fast)}
      style={[styles.box, { backgroundColor: colors.surfaceAlt }]}
      testID="refresh-failed"
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Ionicons name="cloud-offline-outline" size={iconSize.md} color={colors.textMuted} />
      </View>
      <Text variant="bodySmall" style={styles.flex} accessibilityLiveRegion="polite">
        {t('states.notRefreshed')}
      </Text>
      <Pressable
        onPress={() => {
          haptic.tap();
          failed.forEach((l) => void l.reload());
        }}
        disabled={trying}
        accessibilityRole="button"
        accessibilityState={{ busy: trying }}
        hitSlop={SLOP}
        testID="refresh-retry"
      >
        <Text variant="label" color={trying ? colors.textMuted : colors.primary}>
          {trying ? t('states.trying') : t('actions.retry')}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
