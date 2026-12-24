import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { minTouch, motion, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';

const WIDTH = 52;
const HEIGHT = 32;
const GAP = 3;
const THUMB = HEIGHT - GAP * 2;

/** The track and thumb alone, for a row that is itself the switch. */
export function SwitchTrack({ value }: { value: boolean }) {
  const { dark, colors } = useTheme();
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => on.set(withTiming(value ? 1 : 0, { duration: motion.base })), [on, value]);
  const track = useAnimatedStyle(
    () => ({ backgroundColor: interpolateColor(on.get(), [0, 1], [colors.borderStrong, colors.primary]) }),
    [colors.borderStrong, colors.primary],
  );
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: on.get() * (WIDTH - THUMB - GAP * 2) }] }));
  return (
    <Animated.View style={[styles.track, track]}>
      {/* Light in both themes, so the off state stays visible on a dark track. */}
      <Animated.View style={[styles.thumb, { backgroundColor: dark ? colors.text : colors.surface }, thumb]} />
    </Animated.View>
  );
}

type Props = { value: boolean; onValueChange: (value: boolean) => void; label: string; hint?: string; testID?: string };

/** On/off. Drawn by the app, because the system's switch is a different shape and size on each phone. */
export function Switch({ value, onValueChange, label, hint, testID }: Props) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onValueChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      style={styles.touch}
      testID={testID}
    >
      <SwitchTrack value={value} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { minHeight: minTouch, justifyContent: 'center' },
  track: { width: WIDTH, height: HEIGHT, borderRadius: radius.pill, padding: GAP },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.pill },
});
