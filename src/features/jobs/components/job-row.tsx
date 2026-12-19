import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatAddedAt } from '../format';
import { trackerLabel, type JobListItem } from '../types';
import { FitBadge } from './fit-badge';
import { type Tone, toneColors } from './tones';

const STATUS_TONE: Record<JobListItem['trackerStatus'], Tone> = {
  saved: 'neutral',
  applied: 'neutral',
  assessment: 'bonus',
  interview: 'bonus',
  offer: 'match',
  rejected: 'missing',
  withdrawn: 'neutral',
};

/** One job in "Your jobs": fit badge, title, company and tracker status. */
export function JobRow({ item, index, onPress }: { item: JobListItem; index: number; onPress: () => void }) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('jobs');
  const tone = toneColors(STATUS_TONE[item.trackerStatus], colors, dark);
  const sub = [item.company, item.location].filter(Boolean).join(' · ');
  const added = formatAddedAt(item.addedAt);
  const status = trackerLabel(item.trackerStatus);
  const fit = item.fitScore == null ? t('badge.noScore') : t('badge.percent', { score: item.fitScore });
  const a11y = item.company
    ? t('row.a11yWithCompany', { title: item.title, company: item.company, fit, status })
    : t('row.a11y', { title: item.title, fit, status });
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 45).duration(320)}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        style={({ pressed }) => [styles.row, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}
      >
        <FitBadge score={item.fitScore} />
        <View style={styles.body}>
          <Text variant="label" numberOfLines={2} style={styles.title}>
            {item.title}
          </Text>
          {sub ? (
            <Text variant="caption" muted numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
          <View style={styles.meta}>
            <View style={[styles.status, { backgroundColor: tone.bg }]}>
              <Text variant="caption" color={tone.fg} style={styles.statusText}>
                {status}
              </Text>
            </View>
            {added ? (
              <Text variant="caption" muted>
                {added}
              </Text>
            ) : null}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  body: { flex: 1, gap: 3 },
  title: { fontSize: 16, lineHeight: 21 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 },
  status: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  statusText: { fontWeight: '700', fontSize: 12 },
});
