import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type ScaleOption<T extends number> = { value: T; emoji: string; label: string };

type Props<T extends number> = {
  options: readonly ScaleOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
};

/** Row of emoji faces; the picked one grows and the others fade back. */
export function EmojiScale<T extends number>({ options, value, onChange, label }: Props<T>) {
  const selected = options.find((o) => o.value === value);
  return (
    <View style={styles.wrap}>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => (
          <Face key={o.value} option={o} selected={o.value === value} anySelected={value !== null} onPress={() => onChange(o.value)} />
        ))}
      </View>
      <Text variant="heading" center accessibilityLiveRegion="polite">
        {selected ? selected.label : ' '}
      </Text>
    </View>
  );
}

function Face<T extends number>({
  option,
  selected,
  anySelected,
  onPress,
}: {
  option: ScaleOption<T>;
  selected: boolean;
  anySelected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const scale = selected ? 1.18 : 1;
  const opacity = anySelected && !selected ? 0.55 : 1;
  const bg = selected ? colors.primarySoft : colors.surface;
  const border = selected ? colors.primary : colors.border;
  const animated = useAnimatedStyle(
    () => ({
      transform: [{ scale: withSpring(scale, { damping: 12, stiffness: 260 }) }],
      opacity: withTiming(opacity, { duration: 160 }),
      backgroundColor: withTiming(bg, { duration: 160 }),
      borderColor: withTiming(border, { duration: 160 }),
    }),
    [scale, opacity, bg, border],
  );
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityLabel={t('confidence.optionA11y', { value: option.value, total: 5, label: option.label })}
      accessibilityState={{ checked: selected }}
      style={styles.facePress}
    >
      <Animated.View style={[styles.face, animated]}>
        <Text style={styles.emoji}>{option.emoji}</Text>
      </Animated.View>
      <Text variant="caption" muted center>
        {option.value}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs },
  facePress: { flex: 1, alignItems: 'center', gap: spacing.xs },
  face: {
    width: '100%',
    maxWidth: 60,
    aspectRatio: 1,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 28, lineHeight: 36 },
});
