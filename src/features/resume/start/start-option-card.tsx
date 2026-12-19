import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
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

/** Big friendly card for one way of starting a résumé. */
export function StartOptionCard({ emoji, title, body, badge, index, disabled, highlight, onPress, testID }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View entering={FadeInDown.delay(80 + index * 90).duration(420).springify().damping(16)}>
      <AnimatedPressable
        testID={testID}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        onPressIn={() => scale.set(withSpring(0.97, { damping: 15, stiffness: 400 }))}
        onPressOut={() => scale.set(withSpring(1, { damping: 15, stiffness: 400 }))}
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
        <View style={[styles.emojiBox, { backgroundColor: highlight ? colors.surface : colors.surfaceAlt }]}>
          <Text style={styles.emoji} importantForAccessibility="no" accessibilityElementsHidden>
            {emoji}
          </Text>
        </View>
        <View style={styles.text}>
          {badge ? (
            <View style={[styles.badge, { backgroundColor: colors.accent }]}>
              <Text variant="caption" color="#fff" style={styles.badgeText}>
                {badge}
              </Text>
            </View>
          ) : null}
          <Text variant="heading" style={styles.title}>
            {title}
          </Text>
          <Text muted>{body}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </AnimatedPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.xl, borderRadius: radius.xl, borderWidth: 1.5, minHeight: 120 },
  emojiBox: { width: 60, height: 60, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 30, lineHeight: 38 },
  text: { flex: 1, gap: spacing.xs },
  title: { fontSize: 18, lineHeight: 24 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  badgeText: { fontWeight: '700', fontSize: 11, lineHeight: 15 },
});
