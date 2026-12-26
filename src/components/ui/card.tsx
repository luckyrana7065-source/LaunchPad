import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { shadow } from '@/theme/shadow';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';

type Props = {
  children: ReactNode;
  /**
   * 'outlined' (default): surface + hairline border, flat (lists use it: no shadow keeps scrolling smooth).
   * 'raised': surface lifted off the page by a soft two-layer shadow, for the few cards that lead a screen.
   * 'soft': quiet surfaceAlt panel. 'brand': primarySoft highlight.
   */
  tone?: 'outlined' | 'raised' | 'soft' | 'brand';
  /** Inner padding: 'md' (16) for dense cards, 'lg' (24) default. */
  padding?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Makes the whole card one button: one screen-reader stop, press spring and haptic. */
  onPress?: () => void;
  /** Screen-reader text for a pressable card, e.g. its title. Required with onPress. */
  accessibilityLabel?: string;
  /** Extra context read after the label, e.g. the card's description. */
  accessibilityHint?: string;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The one card shape: radius.xl, gap between children. */
export function Card({ children, tone = 'outlined', padding = 'lg', style, testID, onPress, accessibilityLabel, accessibilityHint }: Props) {
  const { colors, dark } = useTheme();
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const bg = tone === 'soft' ? colors.surfaceAlt : tone === 'brand' ? colors.primarySoft : colors.surface;
  const border = tone === 'outlined' ? colors.border : tone === 'raised' && dark ? colors.border : 'transparent';
  const look = [
    styles.card,
    { backgroundColor: bg, borderColor: border, padding: padding === 'md' ? spacing.lg : spacing.xl },
    tone === 'raised' && !dark ? shadow('card') : null,
    style,
  ];

  if (!onPress) {
    return (
      <View testID={testID} style={look}>
        {children}
      </View>
    );
  }
  return (
    <AnimatedPressable
      testID={testID}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
      onPressOut={() => scale.set(withTiming(1, pressTiming))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[look, pressed]}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, borderWidth: 1, gap: spacing.md },
});
