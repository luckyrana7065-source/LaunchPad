import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { LOGO_DOT, LOGO_GRID, LOGO_LINE, LOGO_LINE_LENGTH, LOGO_PLACEMENT, LOGO_STROKE, logoFrame } from '@/components/ui/logo-motion';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  size?: number;
  /** Keep drawing the line again, for waiting screens. Otherwise it plays once and rests. */
  loop?: boolean;
};

/**
 * The app mark: the n flows into the s in one line that ends in an orange dot.
 * The line draws itself, then the dot arrives. With Reduce Motion on it is simply the finished logo.
 */
export function Logo({ size = 72, loop = false }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    // The curves are in logoFrame, so time itself runs evenly.
    const play = withTiming(1, { duration: motion.logo, easing: Easing.linear });
    const rewind = withTiming(0, { duration: motion.countUp, easing: Easing.inOut(Easing.quad) });
    progress.set(loop ? withRepeat(withSequence(play, withDelay(motion.loop, rewind)), -1) : withDelay(motion.slow, play));
    return () => cancelAnimation(progress);
  }, [progress, reduceMotion, loop]);

  const line = useAnimatedProps(() => ({ strokeDashoffset: LOGO_LINE_LENGTH * (1 - logoFrame(progress.value).line) }));
  const dot = useAnimatedProps(() => ({ r: LOGO_DOT.r * Math.max(0, logoFrame(progress.value).dot) }));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('logoLabel')} testID="logo" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${LOGO_GRID} ${LOGO_GRID}`}>
        <Rect width={LOGO_GRID} height={LOGO_GRID} rx={LOGO_GRID * 0.2237} fill={colors.logoTile} />
        {/* A fine edge, so the tile stands out on the welcome gradient. */}
        <Rect x={0.5} y={0.5} width={LOGO_GRID - 1} height={LOGO_GRID - 1} rx={LOGO_GRID * 0.2237 - 0.5} fill="none" stroke={colors.heroGlassBorder} strokeWidth={1} />
        <G transform={LOGO_PLACEMENT}>
          <AnimatedPath
            d={LOGO_LINE}
            fill="none"
            stroke={colors.onHero}
            strokeWidth={LOGO_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[LOGO_LINE_LENGTH, LOGO_LINE_LENGTH]}
            animatedProps={line}
          />
          <AnimatedCircle cx={LOGO_DOT.cx} cy={LOGO_DOT.cy} fill={colors.logoDot} animatedProps={dot} />
        </G>
      </Svg>
    </View>
  );
}
