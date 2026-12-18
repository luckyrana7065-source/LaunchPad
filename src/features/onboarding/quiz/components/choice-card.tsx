import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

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
      borderColor: withTiming(borderColor, { duration: 160 }),
      backgroundColor: withTiming(backgroundColor, { duration: 160 }),
    }),
    [borderColor, backgroundColor],
  );

  const square = role === 'checkbox';

  return (
    <Animated.View entering={FadeInDown.delay(60 + index * 45).duration(320)}>
      <AnimatedPressable
        testID={testID}
        accessibilityRole={role}
        accessibilityLabel={description ? `${label}. ${description}` : label}
        accessibilityState={{ checked: selected, disabled: !!disabled }}
        disabled={disabled}
        onPressIn={() => scale.set(withSpring(0.98, { damping: 15, stiffness: 400 }))}
        onPressOut={() => scale.set(withSpring(1, { damping: 15, stiffness: 400 }))}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={[styles.card, { opacity: disabled ? 0.5 : 1 }, animated]}
      >
        {emoji ? (
          <View style={[styles.emojiBox, { backgroundColor: selected ? colors.surface : colors.surfaceAlt }]}>
            <Text style={styles.emoji} accessibilityElementsHidden importantForAccessibility="no">
              {emoji}
            </Text>
          </View>
        ) : null}
        <View style={styles.texts}>
          <Text variant="label" style={styles.label}>
            {label}
          </Text>
          {description ? (
            <Text variant="caption" muted>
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
            <Animated.View entering={ZoomIn.duration(160)}>
              {badge ? (
                <Text variant="caption" color={colors.primaryText} style={styles.badge}>
                  {badge}
                </Text>
              ) : (
                <Ionicons name="checkmark" size={16} color={colors.primaryText} />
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
  emojiBox: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 22, lineHeight: 28 },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 16, lineHeight: 22 },
  indicator: { width: 26, height: 26, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 13 },
  square: { borderRadius: 7 },
  badge: { fontWeight: '800', lineHeight: 16 },
});
