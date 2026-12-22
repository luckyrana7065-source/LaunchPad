import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { fitColor } from './tones';

/** Compact fit score for list rows; a dash when there's no score yet. `sm` is a small pill for board cards. */
export function FitBadge({ score, size = 'md' }: { score: number | null; size?: 'md' | 'sm' }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const color = score == null ? colors.textMuted : fitColor(score, colors);
  const label = score == null ? t('badge.noScore') : t('badge.percent', { score });
  if (size === 'sm') {
    return (
      <View style={[styles.pill, { borderColor: color }]} accessible accessibilityLabel={label}>
        <Text variant="caption" color={color} style={styles.score}>
          {score == null ? '–' : `${score}%`}
        </Text>
      </View>
    );
  }
  return (
    <View
      style={[styles.badge, { borderColor: color }]}
      accessible
      accessibilityLabel={label}
    >
      <Text variant="heading" color={color} style={styles.score}>
        {score == null ? '–' : `${score}`}
        {score == null ? null : (
          <Text variant="caption" color={color}>
            {'%'}
          </Text>
        )}
      </Text>
      <Text variant="overline" muted>
        {t('badge.caption')}
      </Text>
    </View>
  );
}

const BADGE = 56;

const styles = StyleSheet.create({
  // minWidth/minHeight (not fixed) so the badge grows into a pill at large text sizes.
  badge: { minWidth: BADGE, minHeight: BADGE, paddingHorizontal: spacing.xs, borderRadius: radius.pill, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  score: { fontVariant: ['tabular-nums'] },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill, borderWidth: 1.5 },
});
