import { FlashList } from '@shopify/flash-list';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { BOARD_STAGES } from '../tracker';
import { trackerLabel, type JobListItem, type TrackerStatus } from '../types';
import { BoardCard } from './board-card';

type Props = {
  groups: Record<TrackerStatus, JobListItem[]>;
  onOpen: (item: JobListItem) => void;
  onMove: (item: JobListItem) => void;
};

const COLUMN_MAX = 320;

/** One column per stage, side by side; on a phone each column is most of the screen wide and snaps into place. */
export function Board({ groups, onOpen, onMove }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const { width } = useWindowDimensions();
  const column = Math.min(COLUMN_MAX, Math.round(width * 0.82));
  return (
    <ScrollView
      horizontal
      snapToInterval={column + spacing.md}
      decelerationRate="fast"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.board}
      testID="tracker-board"
    >
      {BOARD_STAGES.map((stage) => {
        const items = groups[stage];
        return (
          <View key={stage} style={[styles.column, { width: column, backgroundColor: colors.surfaceAlt }]}>
            <View style={styles.head} accessible accessibilityRole="header" accessibilityLabel={t('board.columnA11y', { stage: trackerLabel(stage), count: items.length })}>
              <Text variant="label">{trackerLabel(stage)}</Text>
              <Text variant="label" muted>
                {`${items.length}`}
              </Text>
            </View>
            {items.length === 0 ? (
              <Text variant="caption" muted style={styles.empty}>
                {t('board.columnEmpty')}
              </Text>
            ) : (
              <FlashList
                data={items}
                keyExtractor={(i) => i.jobId}
                renderItem={({ item }) => <BoardCard item={item} onOpen={() => onOpen(item)} onMove={() => onMove(item)} />}
                ItemSeparatorComponent={Gap}
                contentContainerStyle={styles.cards}
              />
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  board: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl * 2, gap: spacing.md },
  column: { borderRadius: radius.lg, padding: spacing.sm, flex: 1 },
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  empty: { padding: spacing.md },
  cards: { paddingBottom: spacing.md },
  gap: { height: spacing.sm },
});
