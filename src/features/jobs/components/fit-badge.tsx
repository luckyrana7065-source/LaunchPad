import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { fitColor } from './tones';

/** Compact fit score for list rows; a dash when there's no score yet. */
export function FitBadge({ score }: { score: number | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const color = score == null ? colors.textMuted : fitColor(score, colors);
  return (
    <View
      style={[styles.badge, { borderColor: color }]}
      accessible
      accessibilityLabel={score == null ? t('badge.noScore') : t('badge.percent', { score })}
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
});
