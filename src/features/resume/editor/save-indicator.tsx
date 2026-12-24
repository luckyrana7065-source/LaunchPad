import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { SaveStatus } from './use-autosave';

/**
 * "Saved" (with a tick icon) / "Saving…" / "Saved on this phone" (offline, syncs later) / "Not saved – retry"
 * in the header. Changes are announced politely.
 */
export function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation(['resume', 'common', 'drafts']);

  // Android reads the live regions below; on iOS, say when a save failed or is waiting for the network.
  useEffect(() => {
    if (status === 'error') announce(t('editor.save.retryA11y'));
    if (status === 'offline') announce(t('drafts:save.offlineA11y'));
  }, [status, t]);

  if (status === 'offline') {
    return (
      <Animated.View key="offline" entering={FadeIn.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} accessibilityLiveRegion="polite">
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel={t('drafts:save.offlineA11y')}
          style={[styles.row, styles.button]}
          testID="save-offline"
        >
          <Ionicons name="phone-portrait-outline" size={iconSize.sm} color={colors.textMuted} />
          <Text variant="label" color={colors.textMuted}>
            {t('drafts:save.offline')}
          </Text>
        </Pressable>
      </Animated.View>
    );
  }

  if (status === 'error') {
    return (
      <Animated.View key="error" entering={FadeIn.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} accessibilityLiveRegion="polite">
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={t('editor.save.retryA11y')} style={[styles.row, styles.button]}>
          <Ionicons name="cloud-offline-outline" size={iconSize.sm} color={colors.danger} />
          <Text variant="label" color={colors.danger}>
            {t('editor.save.retry')}
          </Text>
        </Pressable>
      </Animated.View>
    );
  }
  const saving = status === 'saving' || status === 'pending';
  return (
    <Animated.View
      key={saving ? 'saving' : 'saved'}
      entering={FadeIn.duration(motion.base)}
      exiting={FadeOut.duration(motion.fast)}
      style={styles.row}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={saving ? t('editor.save.savingA11y') : t('editor.save.savedA11y')}
    >
      {saving ? <Spinner size="sm" color={colors.textMuted} /> : <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />}
      <Text variant="label" color={saving ? colors.textMuted : colors.success}>
        {saving ? t('common:states.saving') : t('editor.save.saved')}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  button: { minHeight: minTouch, paddingHorizontal: spacing.xs },
});
