import { SKILL_STAGES, type SkillStage } from '@contracts/sprint';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { glide } from '@/components/ui/calm-motion';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  stage: SkillStage;
  /** The three stage names under the bar (the "Sprint done" screen). */
  labels?: boolean;
  testID?: string;
};

/** The step a stage is, 1 to 3. */
export const stageStep = (stage: SkillStage) => SKILL_STAGES.indexOf(stage) + 1;

/**
 * Learning → Practised → Verified as three segments, filled up to the stage reached. Each fill
 * glides in from the left, one after the other; a stage reached later fills in the same way.
 */
export function StageMeter({ stage, labels = false, testID }: Props) {
  const { t } = useTranslation('sprints');
  const { colors } = useTheme();
  const step = stageStep(stage);
  const fill = stage === 'verified' ? colors.success : colors.primary;
  return (
    <View style={styles.wrap} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.bar}>
        {SKILL_STAGES.map((s, i) => (
          <Segment key={s} on={i < step} index={i} color={fill} track={colors.border} thick={labels} />
        ))}
      </View>
      {labels ? (
        <View style={styles.bar}>
          {SKILL_STAGES.map((s, i) => (
            <Text key={s} variant="caption" muted={i !== step - 1} style={[styles.label, i === step - 1 ? { color: fill } : null]}>
              {t(`progress.stage.${s}`)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Segment({ on, index, color, track, thick }: { on: boolean; index: number; color: string; track: string; thick: boolean }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(on ? withDelay(index * motion.stagger, withTiming(1, glide)) : withTiming(0, glide));
  }, [on, index, shown]);
  const style = useAnimatedStyle(() => ({ width: `${shown.get() * 100}%` }));
  return (
    <View style={[styles.segment, thick ? styles.thick : null, { backgroundColor: track }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  bar: { flexDirection: 'row', gap: spacing.xs },
  segment: { flex: 1, height: spacing.xs, borderRadius: radius.pill, overflow: 'hidden' },
  thick: { height: spacing.sm },
  fill: { height: '100%', borderRadius: radius.pill },
  label: { flex: 1, textAlign: 'center' },
});
