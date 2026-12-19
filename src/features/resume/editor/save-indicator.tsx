import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { SaveStatus } from './use-autosave';

/** "Saved ✓" / "Saving…" / "Not saved – retry" in the header. */
export function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation(['resume', 'common']);
  if (status === 'error') {
    return (
      <Animated.View key="error" entering={FadeIn} exiting={FadeOut}>
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={t('editor.save.retryA11y')} hitSlop={8} style={styles.row}>
          <Ionicons name="cloud-offline-outline" size={16} color={colors.danger} />
          <Text variant="caption" color={colors.danger} style={styles.text}>
            {t('editor.save.retry')}
          </Text>
        </Pressable>
      </Animated.View>
    );
  }
  const saving = status === 'saving' || status === 'pending';
  return (
    <Animated.View key={saving ? 'saving' : 'saved'} entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} style={styles.row} accessibilityLiveRegion="polite" accessibilityLabel={saving ? t('editor.save.savingA11y') : t('editor.save.savedA11y')}>
      {saving ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Ionicons name="checkmark-circle" size={16} color={colors.success} />}
      <Text variant="caption" color={saving ? colors.textMuted : colors.success} style={styles.text}>
        {saving ? t('common:states.saving') : t('editor.save.saved')}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  text: { fontWeight: '600' },
});
