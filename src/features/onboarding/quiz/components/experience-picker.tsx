import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { glide, riseIn } from '@/components/ui/calm-motion';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { clampMonths, experienceStage, type ExperienceUnit, growthFor, MAX_EXPERIENCE_YEARS, splitMonths, stepExperience } from '../experience';
import { GrowingPlant } from '../scenes/growth';
import { Chip, ChipGroup } from './chip';
import { ToggleRow } from './toggle-row';

/** Width of one year on the ruler. */
const YEAR = 22;
const YEARS = Array.from({ length: MAX_EXPERIENCE_YEARS + 1 }, (_, i) => i);
const QUICK_YEARS = [2, 5, 10] as const;
const PLANT = 104;
const GROWTH_MS = motion.slow * 2;

type Props = {
  /** Total months, or null before anything is picked. */
  months: number | null;
  internshipsOnly: boolean;
  onChange: (months: number, internshipsOnly: boolean) => void;
};

/**
 * Exact work experience: a ruler of years to slide or tap, a months stepper, quick picks, and a
 * plant that grows with the amount. Under a year, a switch says whether it was all internships.
 *
 * The years row and the months row are laid out alike, − on the left, + on the right, so both
 * minus buttons sit in one column and both plus buttons in another. Each button changes only its
 * own unit, and goes off at that unit's end (stepExperience).
 */
export function ExperiencePicker({ months, internshipsOnly, onChange }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const picked = months !== null;
  const total = months ?? 0;
  const { years, months: extra } = splitMonths(total);
  const underAYear = total > 0 && total < 12;
  const stage = experienceStage(total, internshipsOnly && underAYear);

  const growth = useSharedValue(growthFor(total));
  useEffect(() => {
    growth.set(
      withTiming(growthFor(total), {
        duration: GROWTH_MS,
        easing: glide.easing,
      }),
    );
  }, [growth, total]);
  const meter = useAnimatedStyle(() => ({
    width: `${Math.max(4, growth.value * 100)}%`,
  }));

  const set = (next: number) => {
    const m = clampMonths(next);
    onChange(m, internshipsOnly && m > 0 && m < 12);
  };
  /** A − or + button: null when the step goes past the unit's end, and the button is off. */
  const step = (unit: ExperienceUnit, by: 1 | -1) => stepExperience(total, unit, by);
  const press = (unit: ExperienceUnit, by: 1 | -1) => {
    const next = step(unit, by);
    if (next !== null) set(next);
  };

  const amount =
    years > 0 && extra > 0
      ? t('experience.total', {
          years: t('experience.years', { count: years }),
          months: t('experience.months', { count: extra }),
        })
      : years > 0
        ? t('experience.years', { count: years })
        : extra > 0
          ? t('experience.months', { count: extra })
          : t('experience.years', { count: 0 });

  return (
    <View style={styles.wrap}>
      <Animated.View
        entering={riseIn(0)}
        style={[
          styles.summary,
          {
            backgroundColor: colors.surface,
            borderColor: picked ? colors.primary : colors.border,
          },
        ]}
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${amount}. ${t(`experience.stage.${stage}`)}. ${t(`experience.stageHint.${stage}`)}`}
      >
        <View style={[styles.plant, { backgroundColor: colors.successSoft }]}>
          <GrowingPlant growth={growth} size={PLANT} />
        </View>
        <View style={styles.readout}>
          <Text variant="metricSmall" testID="experience-amount">
            {amount}
          </Text>
          <View style={[styles.stage, { backgroundColor: colors.primarySoft }]}>
            <Text variant="tab" color={colors.primary}>
              {t(`experience.stage.${stage}`)}
            </Text>
          </View>
          <Text variant="caption" muted>
            {t(`experience.stageHint.${stage}`)}
          </Text>
          <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
            <Animated.View style={[styles.fill, { backgroundColor: colors.primary }, meter]} />
          </View>
        </View>
      </Animated.View>

      <View style={styles.block}>
        <View style={styles.labelRow}>
          <Text variant="label">{t('experience.yearsLabel')}</Text>
          <Text variant="caption" muted>
            {t('experience.rulerHint')}
          </Text>
        </View>
        <View style={styles.rulerRow}>
          <Step icon="remove" label={t('experience.lessYear')} disabled={step('year', -1) === null} onPress={() => press('year', -1)} testID="experience-year-less" />
          <YearRuler years={years} picked={picked} onYears={(y) => set(y * 12 + extra)} />
          <Step icon="add" label={t('experience.moreYear')} disabled={step('year', 1) === null} onPress={() => press('year', 1)} testID="experience-year-more" />
        </View>
      </View>

      <View style={styles.block}>
        <View style={styles.labelRow}>
          <Text variant="label">{t('experience.monthsLabel')}</Text>
          <Text variant="caption" muted>
            {t('experience.monthsHint')}
          </Text>
        </View>
        <View style={styles.rulerRow}>
          <Step icon="remove" label={t('experience.lessMonth')} disabled={step('month', -1) === null} onPress={() => press('month', -1)} testID="experience-month-less" />
          <View
            style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t('experience.monthsA11y')}
            accessibilityValue={{ text: t('experience.months', { count: extra }) }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => press('month', e.nativeEvent.actionName === 'increment' ? 1 : -1)}
            testID="experience-months"
          >
            <Text variant="heading" center color={picked ? colors.primary : colors.text}>
              {t('experience.months', { count: extra })}
            </Text>
          </View>
          <Step icon="add" label={t('experience.moreMonth')} disabled={step('month', 1) === null} onPress={() => press('month', 1)} testID="experience-month-more" />
        </View>
      </View>

      <ChipGroup label={t('experience.quickA11y')}>
        <Chip label={t('experience.noneYet')} selected={picked && total === 0} onPress={() => onChange(0, false)} role="radio" testID="experience-none" />
        {QUICK_YEARS.map((y) => (
          <Chip
            key={y}
            label={t('experience.quickYears', { count: y })}
            selected={picked && total === y * 12}
            onPress={() => set(y * 12)}
            role="radio"
            testID={`experience-quick-${y}`}
          />
        ))}
      </ChipGroup>

      {underAYear ? (
        <Animated.View entering={riseIn(0)}>
          <ToggleRow
            label={t('experience.internshipsOnly')}
            description={t('experience.internshipsOnlyHint')}
            value={internshipsOnly}
            onChange={(on) => onChange(total, on)}
            testID="experience-internships"
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** A round − or + button. */
function Step({ icon, label, disabled, onPress, testID }: { icon: 'add' | 'remove'; label: string; disabled: boolean; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.step,
        {
          borderColor: colors.border,
          backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={iconSize.md} color={colors.primary} />
    </Pressable>
  );
}

/**
 * Years on a ruler that scrolls under a fixed marker, a tick a year and a number every five. Sliding
 * stops on whole years; tapping a year moves there. One adjustable control for screen readers.
 *
 * When the year changes from outside (a − or + button, a tap, a quick pick), the ruler slides to it,
 * and that slide passes other years on the way. Those are not choices: only a slide the person makes
 * picks a year, or a tap on 7 → 8 would flick back to 7 and a quick second tap would be lost.
 */
function YearRuler({ years, picked, onYears }: { years: number; picked: boolean; onYears: (years: number) => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const ref = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  /** The year the ruler was last scrolled to by hand, so moving it from outside doesn't fight the finger. */
  const shown = useRef(years);
  /** Where the ruler's own slide is going, until it gets there or the person takes hold of it. */
  const sliding = useRef<number | null>(null);
  const slideTo = (y: number, animated: boolean) => {
    sliding.current = y * YEAR;
    ref.current?.scrollTo({ x: y * YEAR, animated });
  };

  useEffect(() => {
    if (!width || shown.current === years) return;
    shown.current = years;
    slideTo(years, true);
  }, [years, width]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    if (sliding.current !== null) {
      if (Math.abs(x - sliding.current) < 1) sliding.current = null;
      return;
    }
    const y = Math.min(MAX_EXPERIENCE_YEARS, Math.max(0, Math.round(x / YEAR)));
    if (y === shown.current) return;
    shown.current = y;
    haptic.select();
    onYears(y);
  };

  const side = Math.max(0, width / 2 - YEAR / 2);
  return (
    <View
      style={[styles.ruler, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w !== width) {
          setWidth(w);
          // Start on the current year without scrolling there.
          requestAnimationFrame(() => slideTo(years, false));
        }
      }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('experience.yearsA11y')}
      accessibilityValue={{ text: t('experience.years', { count: years }) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onYears(Math.min(MAX_EXPERIENCE_YEARS, Math.max(0, years + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      testID="experience-ruler"
    >
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={YEAR}
        decelerationRate="fast"
        onScroll={onScroll}
        // The person takes hold: from here the years it passes are theirs.
        onScrollBeginDrag={() => {
          sliding.current = null;
        }}
        onMomentumScrollEnd={() => {
          sliding.current = null;
        }}
        scrollEventThrottle={16}
        testID="experience-ruler-scroll"
        contentContainerStyle={{ paddingHorizontal: side }}
        importantForAccessibility="no-hide-descendants"
      >
        {YEARS.map((y) => {
          const major = y % 5 === 0;
          const on = picked && y === years;
          return (
            <Pressable
              key={y}
              onPress={() => {
                haptic.select();
                onYears(y);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('experience.years', { count: y })}
              style={styles.tickBox}
              testID={`experience-year-${y}`}
            >
              <View
                style={[
                  styles.tick,
                  {
                    height: major ? 18 : 10,
                    backgroundColor: on ? colors.primary : major ? colors.borderStrong : colors.border,
                  },
                ]}
              />
              {major || on ? (
                <Text variant="tab" color={on ? colors.primary : colors.textMuted} maxFontSizeMultiplier={1.2} numberOfLines={1} style={styles.tickLabel}>
                  {String(y)}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {/* The marker the years slide under. */}
      <View pointerEvents="none" style={[styles.marker, { backgroundColor: colors.primary }]} />
      <View pointerEvents="none" style={[styles.markerCap, { backgroundColor: colors.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 2,
  },
  plant: {
    width: PLANT,
    height: PLANT,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  readout: { flex: 1, gap: spacing.xs, alignItems: 'flex-start' },
  stage: {
    paddingHorizontal: spacing.sm,
    height: 20,
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  track: {
    alignSelf: 'stretch',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  fill: { height: 6, borderRadius: 3 },
  block: { gap: spacing.sm },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  rulerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ruler: {
    flex: 1,
    height: 60,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  tickBox: {
    width: YEAR,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  tick: { width: 2, borderRadius: 1 },
  tickLabel: { position: 'absolute', bottom: spacing.xs },
  // Down to the ticks, so the chosen year's number shows beneath it.
  marker: {
    position: 'absolute',
    left: '50%',
    top: 0,
    height: 40,
    width: 2,
    transform: [{ translateX: -1 }],
  },
  markerCap: {
    position: 'absolute',
    left: '50%',
    top: 0,
    width: 12,
    height: 6,
    transform: [{ translateX: -6 }],
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  // The months value: the ruler's size and frame, so the two rows match.
  field: {
    flex: 1,
    height: 60,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
