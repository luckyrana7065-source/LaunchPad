import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import {
  type Feather,
  LOGO_BADGE,
  LOGO_FEATHER_STROKE,
  LOGO_FEATHERS,
  LOGO_GRID,
  LOGO_LETTER,
  LOGO_LETTER_STROKE,
  LOGO_PLACEMENT,
  logoFrame,
} from '@/components/ui/logo-motion';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** One feather, drawn outward from under the badge with a dash. */
function WingFeather({ feather, index, progress, color }: { feather: Feather; index: number; progress: SharedValue<number>; color: string }) {
  const drawn = useAnimatedProps(() => {
    const f = logoFrame(progress.value).feathers[index];
    // Hidden until it starts, or its round end would show as a dot before it is drawn.
    return { strokeDashoffset: feather.length * (1 - f), strokeOpacity: f > 0 ? 1 : 0 };
  });
  return (
    <AnimatedPath
      d={feather.d}
      fill="none"
      stroke={color}
      strokeWidth={LOGO_FEATHER_STROKE}
      strokeLinecap="round"
      strokeDasharray={[feather.length, feather.length]}
      animatedProps={drawn}
    />
  );
}

type Props = {
  size?: number;
  /** Keep spreading the wings again, for waiting screens. Otherwise it plays once and rests. */
  loop?: boolean;
};

/**
 * The app mark: pilot's wings, white feathers spreading from an orange badge with an A.
 * The badge arrives, then the wings grow out from behind it. With Reduce Motion on it is simply the finished logo.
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

  const badge = useAnimatedProps(() => ({ r: LOGO_BADGE.r * Math.max(0, logoFrame(progress.value).badge) }));
  const letter = useAnimatedProps(() => ({ strokeOpacity: logoFrame(progress.value).letter }));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('logoLabel')} testID="logo" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${LOGO_GRID} ${LOGO_GRID}`}>
        <Rect width={LOGO_GRID} height={LOGO_GRID} rx={LOGO_GRID * 0.2237} fill={colors.logoTile} />
        {/* A fine edge, so the tile stands out on the welcome gradient. */}
        <Rect x={0.5} y={0.5} width={LOGO_GRID - 1} height={LOGO_GRID - 1} rx={LOGO_GRID * 0.2237 - 0.5} fill="none" stroke={colors.heroGlassBorder} strokeWidth={1} />
        <G transform={LOGO_PLACEMENT}>
          {LOGO_FEATHERS.map((f, i) => (
            <WingFeather key={f.d} feather={f} index={i} progress={progress} color={colors.onHero} />
          ))}
          <AnimatedCircle cx={LOGO_BADGE.cx} cy={LOGO_BADGE.cy} fill={colors.logoDot} animatedProps={badge} />
          <AnimatedPath
            d={LOGO_LETTER}
            fill="none"
            stroke={colors.onHero}
            strokeWidth={LOGO_LETTER_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            animatedProps={letter}
          />
        </G>
      </Svg>
    </View>
  );
}
