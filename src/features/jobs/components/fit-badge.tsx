import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { scoreColor } from '@/features/career/components/format';
import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Compact fit score for list rows; a dash when there's no score yet. */
export function FitBadge({ score }: { score: number | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const color = score == null ? colors.textMuted : scoreColor(score, colors);
  return (
    <View
      style={[styles.badge, { borderColor: color }]}
      accessible
      accessibilityLabel={score == null ? t('badge.noScore') : t('badge.percent', { score })}
    >
      <Text variant="label" color={color} style={styles.score}>
        {score == null ? '–' : `${score}`}
        {score == null ? null : (
          <Text variant="caption" color={color} style={styles.pct}>
            {'%'}
          </Text>
        )}
      </Text>
      <Text variant="caption" muted style={styles.caption}>
        {t('badge.caption')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 56, height: 56, borderRadius: radius.pill, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  score: { fontSize: 17, lineHeight: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pct: { fontSize: 10, fontWeight: '700' },
  caption: { fontSize: 9, lineHeight: 11, letterSpacing: 0.6 },
});
