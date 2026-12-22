import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { haptic } from '@/components/ui/haptics';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { Sheet } from '@/features/resume/components/sheet';
import { minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { addDays, atTime, formatDay, formatTime, FOLLOW_UP_PRESETS, monthGrid, monthTitle, sameDay, startOfDay, WEEKDAYS } from '../dates';

type Props = {
  visible: boolean;
  title: string;
  /** The current value; null starts on `defaultValue`. */
  value: Date | null;
  defaultValue: Date;
  withTime?: boolean;
  /** Follow-up shortcuts ("Tomorrow", "In a week"). */
  presets?: boolean;
  /** Days before this can't be picked (e.g. past dates for a reminder). */
  minDay?: Date;
  /** Days after this can't be picked (e.g. the future for an applied date). */
  maxDay?: Date;
  onSave: (d: Date) => void;
  /** Shown as "Remove" when there is a value to remove. */
  onClear?: () => void;
  onClose: () => void;
};

const STEP_MIN = 30;

/** Pick a day (and a time) without a native picker, so it works the same on Android, iOS and web. */
export function DateSheet(props: Props) {
  // Remount on open, so each opening starts from the current value.
  return props.visible ? <DateSheetBody {...props} /> : null;
}

function DateSheetBody({ title, value, defaultValue, withTime, presets, minDay, maxDay, onSave, onClear, onClose }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [picked, setPicked] = useState<Date>(value ?? defaultValue);
  const [month, setMonth] = useState({ y: picked.getFullYear(), m: picked.getMonth() });
  const disabled = (d: Date) => (minDay && startOfDay(d) < startOfDay(minDay)) || (maxDay && startOfDay(d) > startOfDay(maxDay));

  function pickDay(d: Date) {
    haptic.select();
    setPicked(atTime(d, picked.getHours(), picked.getMinutes()));
  }
  function shiftMonth(n: number) {
    const d = new Date(month.y, month.m + n, 1);
    setMonth({ y: d.getFullYear(), m: d.getMonth() });
  }
  function shiftTime(n: number) {
    haptic.select();
    const next = new Date(picked.getTime() + n * STEP_MIN * 60_000);
    // Stay on the picked day.
    if (sameDay(next, picked)) setPicked(next);
  }

  return (
    <Sheet visible onClose={onClose} title={title}>
      {presets ? (
        <View style={styles.presets} accessibilityRole="radiogroup">
          {FOLLOW_UP_PRESETS.map((p) => {
            const d = atTime(addDays(new Date(), p.days), picked.getHours(), picked.getMinutes());
            return (
              <Chip
                key={p.key}
                role="radio"
                label={t(`dateSheet.presets.${p.key}`)}
                selected={sameDay(d, picked)}
                onPress={() => {
                  pickDay(d);
                  setMonth({ y: d.getFullYear(), m: d.getMonth() });
                }}
              />
            );
          })}
        </View>
      ) : null}

      <View style={styles.monthHead}>
        <IconButton icon="chevron-back" onPress={() => shiftMonth(-1)} accessibilityLabel={t('dateSheet.prevMonth')} />
        <Text variant="label" accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthTitle(month.y, month.m)}
        </Text>
        <IconButton icon="chevron-forward" onPress={() => shiftMonth(1)} accessibilityLabel={t('dateSheet.nextMonth')} />
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.week}>
        {WEEKDAYS.map((w) => (
          <Text key={w} variant="caption" muted center style={styles.cell}>
            {w.slice(0, 2)}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {monthGrid(month.y, month.m).map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((d, di) => {
              if (!d) return <View key={di} style={styles.cell} />;
              const selected = sameDay(d, picked);
              const today = sameDay(d, new Date());
              const off = !!disabled(d);
              return (
                <Pressable
                  key={di}
                  onPress={() => pickDay(d)}
                  disabled={off}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: off }}
                  accessibilityLabel={formatDay(d)}
                  style={styles.cell}
                >
                  <View
                    style={[
                      styles.day,
                      selected && { backgroundColor: colors.primary },
                      !selected && today && { borderColor: colors.primary, borderWidth: 1 },
                    ]}
                  >
                    <Text color={selected ? colors.primaryText : off ? colors.textMuted : colors.text} style={off ? styles.off : undefined}>
                      {d.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {withTime ? (
        <View style={styles.time}>
          <Text variant="label">{t('dateSheet.time')}</Text>
          <View style={styles.stepper}>
            <IconButton icon="remove" onPress={() => shiftTime(-1)} accessibilityLabel={t('dateSheet.earlier')} />
            <Text variant="heading" accessibilityLiveRegion="polite" style={styles.timeLabel}>
              {formatTime(picked)}
            </Text>
            <IconButton icon="add" onPress={() => shiftTime(1)} accessibilityLabel={t('dateSheet.later')} />
          </View>
        </View>
      ) : null}

      <Button title={t('dateSheet.save', { when: formatDay(picked) })} onPress={() => onSave(picked)} disabled={!!disabled(picked)} testID="date-save" />
      {onClear && value ? <Button title={t('dateSheet.clear')} variant="ghost" onPress={onClear} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  monthHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { gap: spacing.xs },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', minHeight: minTouch, justifyContent: 'center' },
  day: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  time: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  timeLabel: { minWidth: 96, textAlign: 'center' },
});
