import { Ionicons } from '@expo/vector-icons';
import type { JobFitKnockout } from '@contracts/job';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { toneColors } from './tones';

/** Hard blockers the fit formula found, each with what it cost. */
export function KnockoutList({ knockouts }: { knockouts: JobFitKnockout[] }) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('jobs');
  if (knockouts.length === 0) return null;
  const c = toneColors('bonus', colors, dark);
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      {knockouts.map((k) => (
        <View key={k.id} style={[styles.item, { backgroundColor: c.bg }]}>
          <Ionicons name="warning" size={18} color={c.fg} />
          <View style={styles.text}>
            <Text variant="label" color={c.fg}>
              {k.message}
            </Text>
            {k.penalty > 0 ? (
              <Text variant="caption" color={c.fg}>
                {t('detail.penalty', { points: Math.round(k.penalty) })}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  text: { flex: 1, gap: 2 },
});
