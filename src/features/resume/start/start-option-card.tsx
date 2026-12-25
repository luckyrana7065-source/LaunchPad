import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { Chip } from '@/components/ui/chip';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  emoji: string;
  title: string;
  body: string;
  badge?: string;
  index: number;
  disabled?: boolean;
  highlight?: boolean;
  onPress: () => void;
  testID?: string;
};

/** Big friendly card for one way of starting a résumé. The highlighted one sits on primarySoft, so its text is full-strength. */
export function StartOptionCard({ emoji, title, body, badge, index, disabled, highlight, onPress, testID }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View entering={FadeInDown.delay(motion.stagger * (index + 1)).duration(motion.slow)}>
      <AnimatedPressable
        testID={testID}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
        onPressOut={() => scale.set(withTiming(1, pressTiming))}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('start.optionA11y', { title, body })}
        accessibilityState={{ disabled: !!disabled }}
        style={[
          styles.card,
          {
            backgroundColor: highlight ? colors.primarySoft : colors.surface,
            borderColor: highlight ? colors.primary : colors.border,
            opacity: disabled ? 0.5 : 1,
          },
          animated,
        ]}
      >
        <View
          style={[styles.emojiBox, { backgroundColor: highlight ? colors.surface : colors.surfaceAlt }]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Text variant="title">{emoji}</Text>
        </View>
        <View style={styles.text}>
          {badge ? <Chip label={badge} tone="accent" /> : null}
          <Text variant="heading">{title}</Text>
          <Text muted={!highlight}>{body}</Text>
        </View>
        <Ionicons name="chevron-forward" size={iconSize.md} color={highlight ? colors.primary : colors.textMuted} />
      </AnimatedPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.xl, borderRadius: radius.xl, borderWidth: 1.5, minHeight: 120 },
  emojiBox: { width: 60, height: 60, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.xs },
});
