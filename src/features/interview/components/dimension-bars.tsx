import { DIMENSIONS, type DimensionScores } from '@contracts/interview';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const BAR_HEIGHT = spacing.sm;

/** The four 1-5 scores as labelled bars. Averages (debrief) show one decimal. */
export function DimensionBars({ scores }: { scores: DimensionScores }) {
  const { colors } = useTheme();
  const { t } = useTranslation('interview');
  return (
    <View style={styles.wrap}>
      {DIMENSIONS.map((k) => {
        const value = scores[k];
        const shown = Number.isInteger(value) ? String(value) : value.toFixed(1);
        const color = value >= 4 ? colors.success : value >= 3 ? colors.primary : colors.warning;
        const name = t(`feedback.dimensions.${k}`);
        return (
          <View key={k} style={styles.row} accessible accessibilityLabel={t('feedback.dimensionA11y', { name, value: shown })}>
            <Text variant="label" style={styles.name}>
              {name}
            </Text>
            <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
              <View style={[styles.fill, { width: `${(Math.min(Math.max(value, 0), 5) / 5) * 100}%`, backgroundColor: color }]} />
            </View>
            <Text variant="label" muted style={styles.value}>
              {`${shown}/5`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { width: 96 },
  track: { flex: 1, height: BAR_HEIGHT, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: BAR_HEIGHT, borderRadius: radius.pill },
  value: { width: 40, textAlign: 'right' },
});
