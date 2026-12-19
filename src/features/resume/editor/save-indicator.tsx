import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { SaveStatus } from './use-autosave';

/** "Saved" (with a tick icon) / "Saving…" / "Not saved – retry" in the header. Changes are announced politely. */
export function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation(['resume', 'common']);

  // Android reads the live regions below; on iOS, say when a save failed.
  useEffect(() => {
    if (status === 'error') announce(t('editor.save.retryA11y'));
  }, [status, t]);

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
      {saving ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />}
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
