import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { iconSize, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * Above a list of open jobs: what the list is, the Job Fit checks left as a pill (amber when none
 * are), and an optional note. The pill moves under the title when both don't fit on one line.
 */
export function ListSummary({ title, note, checksLeft }: { title: string; note?: string; checksLeft: number | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const none = checksLeft === 0;
  const tone = none ? colors.warning : colors.primary;
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <Text variant="label" accessibilityRole="header">
          {title}
        </Text>
        {checksLeft === null ? null : (
          <View
            style={[styles.pill, { backgroundColor: none ? colors.warningSoft : colors.primarySoft }]}
            accessible
            accessibilityLabel={none ? t('open.checksNone') : t('open.checksLeft', { count: checksLeft })}
            testID="jobs-checks-left"
          >
            <Ionicons name="speedometer-outline" size={iconSize.sm} color={tone} />
            <Text variant="caption" color={tone} numberOfLines={1}>
              {none ? t('summary.checksNone') : t('summary.checksLeft', { count: checksLeft })}
            </Text>
          </View>
        )}
      </View>
      {note ? (
        <Text variant="caption" muted>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm, rowGap: spacing.xs },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill },
});
