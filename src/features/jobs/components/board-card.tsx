import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { haptic } from '@/components/ui/haptics';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { upcomingEvent } from '../tracker';
import type { JobListItem } from '../types';
import { FitBadge } from './fit-badge';
import { NextEvent, nextEventText } from './next-event';

type Props = { item: JobListItem; onOpen: () => void; onMove: () => void };

/** A job on the board: title, company, fit and what's next. Tap to open; the arrows button (or a long press) moves it. */
export function BoardCard({ item, onOpen, onMove }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const event = upcomingEvent(item);
  const fit = item.fitScore == null ? t('badge.noScore') : t('badge.percent', { score: item.fitScore });
  const a11y = [item.company ? t('row.titleAtCompany', { title: item.title, company: item.company }) : item.title, fit, nextEventText(event)].filter(Boolean).join('. ');
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable
        onPress={onOpen}
        onLongPress={() => {
          haptic.lift();
          onMove();
        }}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint={t('board.cardHint')}
        style={({ pressed }) => [styles.body, { opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={styles.top}>
          <View style={styles.text}>
            <Text variant="label" numberOfLines={2}>
              {item.title}
            </Text>
            {item.company ? (
              <Text variant="caption" muted numberOfLines={1}>
                {item.company}
              </Text>
            ) : null}
          </View>
          <FitBadge score={item.fitScore} size="sm" />
        </View>
        <NextEvent event={event} />
      </Pressable>
      <IconButton icon="swap-horizontal" onPress={onMove} accessibilityLabel={t('board.moveA11y', { title: item.title })} testID={`board-move-${item.jobId}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderRadius: radius.lg, paddingLeft: spacing.md, paddingVertical: spacing.sm },
  body: { flex: 1, gap: spacing.sm, paddingVertical: spacing.xs },
  top: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  text: { flex: 1, gap: spacing.xs },
});
