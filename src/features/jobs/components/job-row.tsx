import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { CompanyMark } from '@/components/ui/company-mark';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatAddedAt } from '../format';
import { upcomingEvent } from '../tracker';
import { trackerLabel, type JobListItem } from '../types';
import { FitBadge } from './fit-badge';
import { NextEvent, nextEventText } from './next-event';
import { CHIP_TONE, type Tone } from './tones';

const STATUS_TONE: Record<JobListItem['trackerStatus'], Tone> = {
  saved: 'neutral',
  applied: 'neutral',
  assessment: 'bonus',
  interview: 'bonus',
  offer: 'match',
  rejected: 'missing',
  withdrawn: 'neutral',
};

/** One job in "Your jobs": fit badge, title, company, tracker status and what's next. Long press to move it. */
export function JobRow({ item, index, onPress, onMove }: { item: JobListItem; index: number; onPress: () => void; onMove?: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const sub = [item.company, item.location].filter(Boolean).join(' · ');
  const added = formatAddedAt(item.addedAt);
  const status = trackerLabel(item.trackerStatus);
  const fit = item.fitScore == null ? t('badge.noScore') : t('badge.percent', { score: item.fitScore });
  const event = upcomingEvent(item);
  const a11y = [
    item.company ? t('row.a11yWithCompany', { title: item.title, company: item.company, fit, status }) : t('row.a11y', { title: item.title, fit, status }),
    nextEventText(event),
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * motion.stagger).duration(motion.slow)}>
      <Pressable
        onPress={onPress}
        onLongPress={
          onMove
            ? () => {
                haptic.lift();
                onMove();
              }
            : undefined
        }
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint={onMove ? t('board.cardHint') : undefined}
        accessibilityActions={onMove ? [{ name: 'move', label: t('board.moveAction') }] : undefined}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'move' && onMove?.()}
        style={({ pressed }) => [styles.row, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}
      >
        <CompanyMark name={item.company} />
        <View style={styles.body}>
          <Text variant="button" color={colors.primary} numberOfLines={2}>
            {item.title}
          </Text>
          {sub ? (
            <Text variant="bodySmall" muted numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
          <NextEvent event={event} />
          <View style={styles.meta}>
            <Chip label={status} tone={CHIP_TONE[STATUS_TONE[item.trackerStatus]]} />
            {added ? (
              <Text variant="caption" muted>
                {added}
              </Text>
            ) : null}
          </View>
        </View>
        {item.fitScore == null ? null : <FitBadge score={item.fitScore} size="sm" />}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1 },
  body: { flex: 1, gap: spacing.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
});
