import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { easeOut, PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { announce } from '@/components/ui/announce';
import { Art } from '@/components/ui/art';
import { Confetti } from '@/components/ui/confetti';
import { haptic } from '@/components/ui/haptics';
import { Rocket } from '@/components/ui/rocket';
import { Text } from '@/components/ui/text';
import { maxContentWidth, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { ReadyChoices } from '../ready';

const ROCKET = 168;

/** Where each cloud passes (part of the width), its size, and how far through its fall it starts. */
const CLOUDS = [
  { x: -0.08, size: 132, start: 0.12 },
  { x: 0.68, size: 160, start: 0.34 },
  { x: 0.16, size: 88, start: 0.58 },
  { x: 0.78, size: 96, start: 0.82 },
] as const;

/** One cloud falling past, over and over: it is what makes the rocket look like it is climbing. */
function Cloud({ x, size, start, width, height }: { x: number; size: number; start: number; width: number; height: number }) {
  const reduceMotion = useReducedMotion();
  const fall = useSharedValue(start);
  useEffect(() => {
    if (reduceMotion) return;
    fall.set(withRepeat(withTiming(start + 1, { duration: motion.cloud, easing: Easing.linear }), -1, false));
  }, [reduceMotion, start, fall]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (fall.value % 1) * (height + size) - size }] }));
  return (
    <Animated.View style={[styles.cloud, { left: x * width }, style]}>
      <Art name="cloud" size={size} />
    </Animated.View>
  );
}

/**
 * The quiz is saved: their own choices played back under a rocket. It moves on by itself (the button
 * fills up), but never while a screen reader is on or under Reduce Motion, where people need their time.
 */
export function ProfileReady({ name, choices, onDone }: { name: string; choices: ReadyChoices; onDone: () => void }) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('onboarding');
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);
  const y = useSharedValue(reduceMotion ? 0 : height);
  const sway = useSharedValue(-1);
  const thrust = useSharedValue(1);
  const fill = useSharedValue(0);

  const first = name.trim().split(/\s+/)[0];
  const title = first ? t('ready.titleNamed', { name: first }) : t('ready.title');
  useEffect(() => announce(title), [title]);

  useEffect(() => {
    if (reduceMotion) return;
    y.set(withTiming(0, { duration: motion.countUp, easing: easeOut }));
    sway.set(withRepeat(withTiming(1, { duration: motion.drift, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reduceMotion, y, sway]);

  const go = () => {
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    y.set(withTiming(-height, { duration: motion.countUp, easing: Easing.in(Easing.cubic) }, () => scheduleOnRN(onDone)));
  };
  // The timer below must call the latest go(), without starting again each time the screen draws.
  const latestGo = useRef(go);
  useEffect(() => {
    latestGo.current = go;
  });

  useEffect(() => {
    if (reduceMotion) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => true)
      .then((reading) => {
        if (!active || reading) return;
        fill.set(withTiming(1, { duration: motion.autoNext, easing: Easing.linear }));
        timer = setTimeout(() => latestGo.current(), motion.autoNext);
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [reduceMotion, fill]);

  const ship = useAnimatedStyle(() => ({ transform: [{ translateY: y.value + sway.value * spacing.xs }, { rotate: `${sway.value * 3}deg` }] }));
  const filled = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const press = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  return (
    <LinearGradient colors={[colors.primarySoft, colors.background, colors.accentSoft]} style={styles.flex} testID="profile-ready">
      <View style={[StyleSheet.absoluteFill, styles.clip, dark ? styles.night : null]} pointerEvents="none">
        {CLOUDS.map((c) => (
          <Cloud key={c.start} {...c} width={width} height={height} />
        ))}
      </View>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        {/* Runs up under the status bar, so the rocket leaves over the top of the screen, not at the notch. */}
        <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl }]} bounces={false}>
          <View style={styles.ship}>
            <Confetti delay={motion.countUp} />
            <Animated.View style={ship}>
              <Rocket size={ROCKET} thrust={thrust} />
            </Animated.View>
          </View>
          <Animated.View entering={FadeInUp.delay(motion.slow).duration(motion.slow)} style={styles.texts}>
            <Text variant="title" center accessibilityRole="header">
              {title}
            </Text>
          </Animated.View>
          <Animated.View entering={FadeInUp.delay(motion.slow * 2).duration(motion.slow)} style={styles.texts}>
            <Text variant="overline" center color={colors.primary}>
              {t('ready.eyebrow')}
            </Text>
            <Text variant="heading" center>
              {t(`ready.${choices.kind}`)}
            </Text>
          </Animated.View>
          <View style={styles.chips}>
            {[...choices.labels, ...(choices.more ? [t('ready.more', { count: choices.more })] : [])].map((label, i) => (
              <Animated.View
                key={label}
                entering={FadeIn.delay(motion.slow * 3 + i * motion.stagger * 3)
                  .duration(motion.slow).easing(easeOut)}
                style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}
              >
                <Text variant="label" center>
                  {label}
                </Text>
              </Animated.View>
            ))}
          </View>
        </ScrollView>
        <Animated.View entering={FadeInDown.delay(motion.slow * 3).duration(motion.slow)} style={[styles.footer, pressed]}>
          <Pressable
            onPress={() => {
              haptic.tap();
              go();
            }}
            onPressIn={() => press.set(withTiming(PRESSED_SCALE, pressTiming))}
            onPressOut={() => press.set(withTiming(1, pressTiming))}
            disabled={leaving}
            accessibilityRole="button"
            accessibilityLabel={t('ready.cta')}
            style={[styles.button, { backgroundColor: colors.primary }]}
            testID="ready-continue"
          >
            <Animated.View style={[styles.fill, { backgroundColor: colors.primaryStrong }, filled]} />
            <Text variant="button" color={colors.primaryText} center>
              {t('ready.cta')}
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  clip: { overflow: 'hidden' },
  // White clouds behind white words: at night they are faint enough to read over.
  night: { opacity: 0.16 },
  cloud: { position: 'absolute', top: 0 },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.xl, padding: spacing.xl },
  // Room for the flame below the rocket.
  ship: { alignItems: 'center', justifyContent: 'center', paddingBottom: ROCKET * 0.4 },
  texts: { gap: spacing.sm, maxWidth: maxContentWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, maxWidth: maxContentWidth },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  footer: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  button: { minHeight: 56, borderRadius: radius.lg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
});
