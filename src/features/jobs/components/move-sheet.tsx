import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Sheet } from '@/features/resume/components/sheet';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { trackerLabel, TRACKER_STATUSES, type TrackerStatus } from '../types';

type Props = { job: { title: string; trackerStatus: TrackerStatus } | null; onMove: (s: TrackerStatus) => void; onClose: () => void };

/** "Move to": every stage, the current one ticked. */
export function MoveSheet({ job, onMove, onClose }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <Sheet visible={!!job} onClose={onClose} title={t('move.title')} subtitle={job?.title}>
      <View accessibilityRole="radiogroup" style={styles.list}>
        {TRACKER_STATUSES.map((s) => {
          const current = s === job?.trackerStatus;
          return (
            <Pressable
              key={s}
              onPress={() => (current ? onClose() : onMove(s))}
              accessibilityRole="radio"
              accessibilityState={{ checked: current }}
              style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
              testID={`move-${s}`}
            >
              <Text variant={current ? 'label' : 'body'}>{trackerLabel(s)}</Text>
              {current ? <Ionicons name="checkmark" size={iconSize.md} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  row: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderRadius: radius.md },
});
