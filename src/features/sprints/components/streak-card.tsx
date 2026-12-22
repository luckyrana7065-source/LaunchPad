import { Ionicons } from '@expo/vector-icons';
import type { StreakState } from '@contracts/sprint';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { iconSize, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The streak headline and today's status, as plain text (also the card's screen-reader label). */
export function streakText(streak: StreakState, t: (key: string, opts?: Record<string, unknown>) => string): { title: string; status: string } {
  const title = streak.current > 0 ? t('streak.days', { count: streak.current }) : t('streak.none');
  const status = streak.doneToday ? t('streak.doneToday') : streak.current > 0 ? t('streak.keepGoing') : t('streak.first');
  return { title, status };
}

/** The streak: days in a row, today's status, the longest, and the weekly freeze. Gentle, never guilt. */
export function StreakCard({
  streak,
  onPress,
  compact,
  testID = 'streak-card',
}: {
  streak: StreakState;
  onPress?: () => void;
  compact?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation('sprints');
  const { title, status } = streakText(streak, t as never);
  const freeze = streak.current > 0 && !streak.doneToday ? (streak.freezeAvailable ? t('streak.freeze') : t('streak.freezeUsed')) : null;
  const lit = streak.current > 0;
  return (
    <Card padding="md" onPress={onPress} accessibilityLabel={[title, status, freeze].filter(Boolean).join('. ')} style={styles.row} testID={testID}>
      <View style={[styles.flame, { backgroundColor: lit ? colors.accentSoft : colors.surfaceAlt }]}>
        <Ionicons name={lit ? 'flame' : 'flame-outline'} size={iconSize.lg} color={lit ? colors.accent : colors.textMuted} />
      </View>
      <View style={styles.text}>
        <Text variant="heading">{title}</Text>
        <Text variant="bodySmall" muted>
          {status}
        </Text>
        {!compact && streak.longest > 1 ? (
          <Text variant="caption" muted>
            {t('streak.longest', { count: streak.longest })}
          </Text>
        ) : null}
        {!compact && freeze ? (
          <Text variant="caption" muted>
            {freeze}
          </Text>
        ) : null}
      </View>
      {streak.doneToday ? <Ionicons name="checkmark-circle" size={iconSize.lg} color={colors.success} /> : null}
      {onPress ? <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} /> : null}
    </Card>
  );
}

const FLAME = 48;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: spacing.xs },
  flame: {
    width: FLAME,
    height: FLAME,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
