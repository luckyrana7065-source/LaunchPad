import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const INDICATOR = 26;

type Props = {
  label: string;
  description?: string;
  emoji?: string;
  selected: boolean;
  onPress: () => void;
  /** radio = pick one, checkbox = pick many. */
  role?: 'radio' | 'checkbox';
  /** Shown in place of the tick, e.g. a rank "1". */
  badge?: string;
  disabled?: boolean;
  /** Position in the list, for the staggered entrance. */
  index?: number;
  testID?: string;
};

/** Large tappable option with an animated selected state. */
export function ChoiceCard({ label, description, emoji, selected, onPress, role = 'radio', badge, disabled, index = 0, testID }: Props) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const borderColor = selected ? colors.primary : colors.border;
  const backgroundColor = selected ? colors.primarySoft : colors.surface;
  const animated = useAnimatedStyle(
    () => ({
      transform: [{ scale: scale.value }],
      borderColor: withTiming(borderColor, { duration: motion.fast }),
      backgroundColor: withTiming(backgroundColor, { duration: motion.fast }),
    }),
    [borderColor, backgroundColor],
  );

  const square = role === 'checkbox';

  return (
    <Animated.View entering={FadeInDown.delay(index * motion.stagger).duration(motion.slow)}>
      <AnimatedPressable
        testID={testID}
        accessibilityRole={role}
        accessibilityLabel={description ? `${label}. ${description}` : label}
        accessibilityState={{ checked: selected, disabled: !!disabled }}
        disabled={disabled}
        onPressIn={() => scale.set(withSpring(0.98, motion.pressSpring))}
        onPressOut={() => scale.set(withSpring(1, motion.pressSpring))}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={[styles.card, { opacity: disabled ? 0.5 : 1 }, animated]}
      >
        {emoji ? (
          <View
            style={[styles.emojiBox, { backgroundColor: selected ? colors.surface : colors.surfaceAlt }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text variant="metricSmall">{emoji}</Text>
          </View>
        ) : null}
        <View style={styles.texts}>
          <Text variant="button">{label}</Text>
          {description ? (
            // Selected cards sit on primarySoft, a tinted panel: textMuted isn't AA there.
            <Text variant="caption" muted={!selected}>
              {description}
            </Text>
          ) : null}
        </View>
        <View
          style={[
            styles.indicator,
            square ? styles.square : styles.round,
            { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : 'transparent' },
          ]}
        >
          {selected ? (
            <Animated.View entering={ZoomIn.duration(motion.fast)}>
              {badge ? (
                <Text variant="label" color={colors.primaryText} maxFontSizeMultiplier={1}>
                  {badge}
                </Text>
              ) : (
                <Ionicons name="checkmark" size={iconSize.sm} color={colors.primaryText} />
              )}
            </Animated.View>
          ) : null}
        </View>
      </AnimatedPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  emojiBox: { width: minTouch, height: minTouch, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1 },
  // The tick/rank dot is a fixed graphic; its rank digit doesn't scale (the card's label carries it).
  indicator: { width: INDICATOR, height: INDICATOR, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: radius.pill },
  square: { borderRadius: radius.sm },
});
