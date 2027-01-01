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
import Svg, { Circle, Path } from 'react-native-svg';
import {
  type Feather,
  LOGO_ASPECT,
  LOGO_BADGE,
  LOGO_BOUNDS,
  LOGO_FEATHER_STROKE,
  LOGO_FEATHERS,
  LOGO_LETTER,
  LOGO_LETTER_STROKE,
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
  /** How wide the mark is; its height follows. */
  width?: number;
  /** What it sits on: the page (wings in the theme's colours) or the brand gradient (white wings). */
  on?: 'page' | 'hero';
  /** Keep spreading the wings again, for waiting screens. Otherwise it plays once and rests. */
  loop?: boolean;
};

/**
 * The app mark: pilot's wings spreading from an orange badge with an A, drawn straight on the
 * screen with no tile round it. The badge arrives, then the wings grow out from behind it.
 * With Reduce Motion on it is simply the finished logo.
 */
export function Logo({ width = 120, on = 'page', loop = false }: Props) {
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

  const height = width / LOGO_ASPECT;
  const wings = on === 'hero' ? colors.onHero : colors.logoWings;
  const badgeFill = on === 'hero' ? colors.logoOnHeroBadge : colors.logoBadge;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('logoLabel')} testID="logo" style={{ width, height }}>
      {/* Only the mark's own area: it sits on the screen with nothing round it. */}
      <Svg width={width} height={height} viewBox={`${LOGO_BOUNDS.x} ${LOGO_BOUNDS.y} ${LOGO_BOUNDS.width} ${LOGO_BOUNDS.height}`}>
        {LOGO_FEATHERS.map((f, i) => (
          <WingFeather key={f.d} feather={f} index={i} progress={progress} color={wings} />
        ))}
        <AnimatedCircle cx={LOGO_BADGE.cx} cy={LOGO_BADGE.cy} fill={badgeFill} animatedProps={badge} />
        <AnimatedPath
          d={LOGO_LETTER}
          fill="none"
          stroke={colors.logoLetter}
          strokeWidth={LOGO_LETTER_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          animatedProps={letter}
        />
      </Svg>
    </View>
  );
}
