import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { LOGO_AT_REST, LOGO_FILL, LOGO_GRID, LOGO_SHAPES, logoFrame, type LogoFrame } from '@/components/ui/logo-motion';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  size?: number;
  /** Keep searching and finding, for waiting screens. Otherwise it plays once and rests. */
  loop?: boolean;
  /** The finished logo without movement, for places people see all the time. */
  still?: boolean;
};

/**
 * The app mark: a magnifying glass that finds a briefcase and ticks it.
 * Drawn with plain views, so it needs no image or SVG library. With Reduce Motion on it is
 * simply the finished logo.
 */
export function Logo({ size = 72, loop = false, still = false }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const rests = reduceMotion || still;
  const progress = useSharedValue(rests ? 1 : 0);
  const unit = size / LOGO_GRID;

  useEffect(() => {
    if (rests) {
      progress.set(1);
      return;
    }
    progress.set(0);
    // The curves are in logoFrame, so time itself runs evenly.
    const play = withTiming(1, { duration: motion.logo, easing: Easing.linear });
    const rewind = withTiming(0, { duration: motion.countUp, easing: Easing.inOut(Easing.quad) });
    progress.set(loop ? withRepeat(withSequence(play, withDelay(motion.loop, rewind)), -1) : withDelay(motion.slow, play));
    return () => cancelAnimation(progress);
  }, [progress, rests, loop]);

  const glass = useAnimatedStyle(() => {
    const f = logoFrame(progress.value);
    return { transform: [{ translateX: f.x * size }, { translateY: f.y * size }, { rotate: `${f.tilt}deg` }, { scale: f.scale * LOGO_FILL }] };
  });
  const caseHandle = useAnimatedStyle(() => ({ transform: [{ scaleY: logoFrame(progress.value).caseHandle }] }));

  const { lens, caseHandle: grip } = LOGO_SHAPES;
  const ink = { borderColor: colors.onHero };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('logoLabel')} testID="logo">
      <LinearGradient
        colors={colors.logoGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.tile, { width: size, height: size, borderRadius: size * 0.23 }]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, glass]}>
          <Animated.View
            style={[
              styles.shape,
              ink,
              styles.openBelow,
              {
                left: grip.x * unit,
                top: grip.y * unit,
                width: grip.width * unit,
                height: grip.height * unit,
                borderWidth: grip.stroke * unit,
                borderTopLeftRadius: grip.radius * unit,
                borderTopRightRadius: grip.radius * unit,
              },
              caseHandle,
            ]}
          />
          <Line shape="glassHandle" unit={unit} color={colors.onHero} />
          <View
            style={[
              styles.shape,
              ink,
              {
                left: lens.x * unit,
                top: lens.y * unit,
                width: lens.width * unit,
                height: lens.height * unit,
                borderWidth: lens.stroke * unit,
                borderRadius: lens.radius * unit,
              },
            ]}
          />
          <Line shape="tickShort" unit={unit} color={colors.logoTick} progress={progress} />
          <Line shape="tickLong" unit={unit} color={colors.logoTick} progress={progress} />
        </Animated.View>
        {/* A fine edge, so the tile stands out on the welcome gradient. */}
        <View style={[StyleSheet.absoluteFill, styles.edge, { borderRadius: size * 0.23, borderColor: colors.heroGlassBorder }]} />
      </LinearGradient>
    </View>
  );
}

type LineProps = { shape: 'glassHandle' | 'tickShort' | 'tickLong'; unit: number; color: string; progress?: SharedValue<number> };

/** A straight line with round ends. With `progress` it is drawn from its first point. */
function Line({ shape, unit, color, progress }: LineProps) {
  const { x, y, length, angle, stroke } = LOGO_SHAPES[shape];
  const half = (stroke / 2) * unit;
  const drawn = useAnimatedStyle(() => {
    const frame: LogoFrame = progress ? logoFrame(progress.value) : LOGO_AT_REST;
    const share = shape === 'glassHandle' ? 1 : frame[shape];
    return { width: half * 2 + length * unit * share, opacity: share > 0 ? 1 : 0 };
  });
  return (
    <Animated.View
      style={[
        styles.shape,
        {
          left: x * unit - half,
          top: y * unit - half,
          height: half * 2,
          borderRadius: half,
          backgroundColor: color,
          transformOrigin: [half, half, 0],
          transform: [{ rotate: `${angle}deg` }],
        },
        drawn,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden' },
  edge: { borderWidth: StyleSheet.hairlineWidth * 2 },
  shape: { position: 'absolute' },
  openBelow: { borderBottomWidth: 0, transformOrigin: 'bottom' },
});
