import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '@/components/ui/chip';
import { IconButton } from '@/components/ui/icon-button';
import { TextField } from '@/components/ui/text-field';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { StageFilter } from '../tracker';
import { trackerLabel, TRACKER_STATUSES } from '../types';

export type TrackerView = 'list' | 'board';

type Props = {
  query: string;
  onQuery: (q: string) => void;
  view: TrackerView;
  onView: (v: TrackerView) => void;
  stage: StageFilter;
  onStage: (s: StageFilter) => void;
  counts: Record<StageFilter, number>;
};

/** Search, List/Board switch and (in the list) stage filters with counts. */
export function TrackerHeader({ query, onQuery, view, onView, stage, onStage, counts }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <View style={styles.search}>
          <TextField
            label={t('list.searchLabel')}
            value={query}
            onChangeText={onQuery}
            placeholder={t('list.searchPlaceholder')}
            returnKeyType="search"
            autoCorrect={false}
            prefix={<Ionicons name="search" size={iconSize.sm} color={colors.textMuted} style={styles.icon} />}
            testID="tracker-search"
          />
        </View>
        {query ? <IconButton icon="close-circle" onPress={() => onQuery('')} accessibilityLabel={t('list.clearSearch')} /> : null}
      </View>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('list.viewA11y')}>
        <Chip role="radio" label={t('list.viewList')} selected={view === 'list'} onPress={() => onView('list')} icon={<Ionicons name="list" size={iconSize.sm} color={colors.text} />} testID="view-list" />
        <Chip role="radio" label={t('list.viewBoard')} selected={view === 'board'} onPress={() => onView('board')} icon={<Ionicons name="grid-outline" size={iconSize.sm} color={colors.text} />} testID="view-board" />
      </View>
      {view === 'list' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('list.filterA11y')}>
          {(['all', ...TRACKER_STATUSES] as const).map((s) =>
            s === 'all' || counts[s] > 0 || stage === s ? (
              <Chip
                key={s}
                role="radio"
                label={t('list.filterCount', { label: s === 'all' ? t('list.filterAll') : trackerLabel(s), count: counts[s] })}
                selected={stage === s}
                onPress={() => onStage(s)}
                testID={`filter-${s}`}
              />
            ) : null,
          )}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  search: { flex: 1 },
  icon: { marginRight: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
