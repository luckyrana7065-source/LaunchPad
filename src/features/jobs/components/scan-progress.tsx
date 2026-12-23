import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { scanMessageAt } from './scan-progress-logic';

const FRAME_W = 210;
const FRAME_H = 300;
/** The bar eases toward 92% over a typical scan; it is pacing for a long wait, not a transition. */
const EXPECTED_SCAN_MS = 26_000;

/** Enough of the pasted post to fill the card. */
const PREVIEW_CHARS = 700;

function useElapsed(stepMs: number): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - start), stepMs);
    return () => clearInterval(id);
  }, [stepMs]);
  return elapsed;
}

function Corner({ style, color }: { style: object; color: string }) {
  return <View style={[styles.corner, { borderColor: color }, style]} />;
}

/**
 * "Reading your screenshot" state: the screenshots fanned out (or the pasted text), a glowing scan
 * line sweeping over the top one, rotating friendly status lines and a
 * progress bar that eases toward done over the usual 10-30 s.
 */
export function ScanProgress({ uris = [], text }: { uris?: string[]; text?: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const reduceMotion = useReducedMotion();
  const elapsed = useElapsed(400);
  const message = scanMessageAt(elapsed, text ? 'text' : 'screenshots');

  // Speak each new step. Android reads the live region below; iOS needs an announcement.
  useEffect(() => announce(message), [message]);

  const sweep = useSharedValue(0);
  const progress = useSharedValue(0);
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!reduceMotion) {
      sweep.set(
        withRepeat(
          withSequence(
            withTiming(1, { duration: motion.loop, easing: Easing.inOut(Easing.cubic) }),
            withTiming(0, { duration: motion.loop, easing: Easing.inOut(Easing.cubic) }),
          ),
          -1,
        ),
      );
      pulse.set(withRepeat(withSequence(withTiming(1.03, { duration: motion.loop / 2 }), withTiming(1, { duration: motion.loop / 2 })), -1));
    }
    progress.set(withTiming(0.92, { duration: EXPECTED_SCAN_MS, easing: Easing.out(Easing.quad) }));
  }, [reduceMotion, sweep, progress, pulse]);

  const lineStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.value * (FRAME_H - 56) }] }));
  const glowStyle = useAnimatedStyle(() => ({ height: 28 + sweep.value * (FRAME_H - 56), opacity: 0.18 }));
  const frameStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const barStyle = useAnimatedStyle(() => ({ width: `${Math.round(progress.value * 100)}%` }));

  const back = uris.slice(1, 3);
  return (
    <View
      style={styles.wrap}
      accessibilityLiveRegion="polite"
      accessible
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      accessibilityLabel={t('progress.a11y', { message })}
    >
      <Animated.View style={[styles.stage, frameStyle]}>
        {back.map((uri, i) => (
          <Animated.View
            key={uri}
            entering={FadeIn.delay(motion.stagger * 2 * i).duration(motion.base)}
            style={[styles.card, styles.backCard, { borderColor: colors.border, transform: [{ rotate: i === 0 ? '-7deg' : '7deg' }, { translateX: i === 0 ? -22 : 22 }] }]}
          >
            <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Animated.View>
        ))}
        <View style={[styles.card, { borderColor: colors.primary, backgroundColor: colors.surfaceAlt }]}>
          {uris[0] ? <Image source={{ uri: uris[0] }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {text ? (
            <Text variant="caption" muted style={styles.pasted}>
              {text.slice(0, PREVIEW_CHARS)}
            </Text>
          ) : null}
          <Animated.View style={[styles.glow, { backgroundColor: colors.primary }, glowStyle]} />
          <Animated.View style={[styles.line, lineStyle]}>
            <LinearGradient
              colors={['transparent', colors.primary, colors.accent, colors.primary, 'transparent']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={[styles.lineInner, { shadowColor: colors.primary }]}
            />
          </Animated.View>
          <Corner color={colors.primaryText} style={styles.tl} />
          <Corner color={colors.primaryText} style={styles.tr} />
          <Corner color={colors.primaryText} style={styles.bl} />
          <Corner color={colors.primaryText} style={styles.br} />
        </View>
      </Animated.View>

      <View style={styles.messageBox}>
        <Animated.View key={message} entering={FadeInDown.duration(motion.base)} exiting={FadeOutUp.duration(motion.fast)}>
          <Text variant="heading" center>
            {message}
          </Text>
        </Animated.View>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <Animated.View style={[styles.bar, { backgroundColor: colors.primary }, barStyle]} />
      </View>
      <Text variant="caption" muted center>
        {t(text ? 'progress.noteText' : 'progress.note')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xl, paddingVertical: spacing.xl },
  stage: { width: FRAME_W + 60, height: FRAME_H + 20, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', width: FRAME_W, height: FRAME_H, borderRadius: radius.lg, borderWidth: 2, overflow: 'hidden' },
  pasted: { padding: spacing.md },
  backCard: { opacity: 0.55 },
  glow: { position: 'absolute', left: 0, right: 0, top: 0 },
  line: { position: 'absolute', left: 0, right: 0, top: spacing.md, height: 28, justifyContent: 'center' },
  lineInner: { height: 3, borderRadius: radius.pill, shadowOpacity: 0.9, shadowRadius: spacing.sm, shadowOffset: { width: 0, height: 0 } },
  corner: { position: 'absolute', width: 22, height: 22, borderWidth: 0 },
  tl: { top: spacing.md, left: spacing.md, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 6 },
  tr: { top: spacing.md, right: spacing.md, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 6 },
  bl: { bottom: spacing.md, left: spacing.md, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 6 },
  br: { bottom: spacing.md, right: spacing.md, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 6 },
  messageBox: { minHeight: 56, justifyContent: 'center', alignSelf: 'stretch' },
  track: { alignSelf: 'stretch', height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: radius.pill },
});
