import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { Text } from '@/components/ui/text';
import { shadow } from '@/theme/shadow';
import { motion, type ColorTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { CurrentStatus, EducationLevel } from '../../types';

/*
 * The pictures on the "Which describes you?" and "Highest education" answers: small app screens,
 * drawn with views so they take the theme's colours (light and dark) and stay sharp. Each one draws
 * itself in once as the question opens, a moment after its tile; choosing the answer finishes a
 * last detail (a star, a seal, a match). No loops, no bounce. Under Reduce Motion they appear drawn.
 * Decorative: the label under each says what it means. Text in them is only numbers, so nothing to translate.
 */

type Scene = (props: { build: SharedValue<number>; pick: SharedValue<number>; colors: ColorTokens; dark: boolean }) => ReactNode;

/** Drawing size; scaled to the height the tile gives. */
const W = 128;
const H = 84;
/** The drawing starts once its tile has mostly arrived. */
const START_DELAY = 120;

function ease(t: number) {
  'worklet';
  return 1 - (1 - t) ** 3;
}

/** How far along [from, to] of the drawing p is, eased: 0 before, 1 after. */
function stage(p: number, from: number, to: number) {
  'worklet';
  return ease(interpolate(p, [from, to], [0, 1], 'clamp'));
}

type At = readonly [number, number];

/** Fades in while settling a few points, between `at` of p. */
function Show({ p, at, style, children }: { p: SharedValue<number>; at: At; style?: ViewStyle | ViewStyle[]; children?: ReactNode }) {
  const animated = useAnimatedStyle(() => {
    const t = stage(p.value, at[0], at[1]);
    return { opacity: t, transform: [{ translateY: 3 * (1 - t) }] };
  });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** A bar on its track, filling from the left to `fill` of `w` between `at` of p (and to `more` with q). */
function Bar({ p, at, w, h = 5, fill, color, track, style, q, more = 0 }: { p: SharedValue<number>; at: At; w: number; h?: number; fill: number; color: string; track: string; style: ViewStyle; q?: SharedValue<number>; more?: number }) {
  const animated = useAnimatedStyle(() => {
    const shown = (fill + more * (q ? q.value : 0)) * stage(p.value, at[0], at[1]);
    return { transform: [{ translateX: -w * (1 - shown) }] };
  });
  return (
    <View style={[{ position: 'absolute', width: w, height: h, borderRadius: h / 2, backgroundColor: track, overflow: 'hidden' }, style]}>
      <Animated.View style={[{ width: w, height: h, borderRadius: h / 2, backgroundColor: color }, animated]} />
    </View>
  );
}

/** A still line of "text". */
function Line({ w, h = 4, color, style }: { w: number; h?: number; color: string; style: ViewStyle }) {
  return <View style={[{ position: 'absolute', width: w, height: h, borderRadius: h / 2, backgroundColor: color }, style]} />;
}

/** A small app card. */
function Card({ style, colors, dark, children }: { style: ViewStyle; colors: ColorTokens; dark: boolean; children?: ReactNode }) {
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, dark ? null : shadow('low'), style]}>{children}</View>;
}

/** An icon in a filled circle. */
function Dot({ icon, size, color, bg, style }: { icon: ComponentProps<typeof Ionicons>['name']; size: number; color: string; bg: string; style: ViewStyle }) {
  return (
    <View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Ionicons name={icon} size={Math.round(size * 0.6)} color={color} />
    </View>
  );
}

/** A number in a pill, as on a score. Doesn't grow with the text size: it is part of the drawing. */
function Pill({ children, color, bg, style }: { children: string; color: string; bg: string; style: ViewStyle }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      <Text variant="tab" color={color} maxFontSizeMultiplier={1}>
        {children}
      </Text>
    </View>
  );
}

// ---------- Which describes you right now? ----------

/** Finishing school: a report card whose marks fill in; choosing it earns a star. */
const School: Scene = ({ build, pick, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 22, top: 6, width: 84, height: 72 }}>
      <Dot icon="school" size={18} color={colors.primaryText} bg={colors.primary} style={{ left: 8, top: 8 }} />
      <Line w={34} color={colors.text} style={{ left: 32, top: 10, opacity: 0.75 }} />
      <Line w={22} color={colors.border} style={{ left: 32, top: 19 }} />
      {[0, 1, 2].map((i) => (
        <View key={i}>
          <Line w={12} color={colors.border} style={{ left: 8, top: 36 + i * 12 }} />
          <Bar p={build} at={[0.15 + i * 0.12, 0.6 + i * 0.12]} w={50} fill={[0.7, 0.55, 0.62][i]} q={pick} more={[0.22, 0.3, 0.26][i]} color={colors.primary} track={colors.surfaceAlt} style={{ left: 26, top: 35.5 + i * 12 }} />
        </View>
      ))}
    </Card>
    <Show p={pick} at={[0.2, 1]} style={{ position: 'absolute', left: 92, top: 0 }}>
      <Dot icon="star" size={20} color={colors.primaryText} bg={colors.accent} style={{ left: 0, top: 0 }} />
    </Show>
  </>
);

/** College student: semester progress, five of eight lit; choosing it moves on to the sixth. */
const College: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 14, top: 12, width: 100, height: 60 }}>
    <Dot icon="library" size={18} color={colors.primaryText} bg={colors.primary} style={{ left: 8, top: 8 }} />
    <Line w={40} color={colors.text} style={{ left: 32, top: 10, opacity: 0.75 }} />
    <Line w={28} color={colors.border} style={{ left: 32, top: 19 }} />
    {Array.from({ length: 8 }, (_, i) => (
      <View key={i} style={{ position: 'absolute', left: 8 + i * 11, top: 40, width: 7, height: 10, borderRadius: 2, backgroundColor: colors.surfaceAlt }}>
        {i < 6 ? <Show p={i < 5 ? build : pick} at={i < 5 ? [0.2 + i * 0.1, 0.4 + i * 0.1] : [0, 1]} style={[StyleSheet.absoluteFill as ViewStyle, { borderRadius: 2, backgroundColor: colors.primary }]} /> : null}
      </View>
    ))}
  </Card>
);

/** Recent graduate: a certificate writes itself; choosing it presses the seal. */
const Graduate: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 16, top: 8, width: 96, height: 68 }}>
    <View style={[styles.frame, { borderColor: colors.border }]} />
    <Show p={build} at={[0.1, 0.45]} style={{ position: 'absolute', left: 0, right: 0, top: 13, alignItems: 'center' }}>
      <Ionicons name="school-outline" size={14} color={colors.primary} />
    </Show>
    <Bar p={build} at={[0.3, 0.65]} w={52} h={4} fill={1} color={colors.text} track={colors.surface} style={{ left: 22, top: 32, opacity: 0.75 }} />
    <Bar p={build} at={[0.45, 0.8]} w={36} h={4} fill={1} color={colors.border} track={colors.surface} style={{ left: 30, top: 41 }} />
    <Bar p={build} at={[0.6, 0.95]} w={22} h={2} fill={1} color={colors.textMuted} track={colors.surface} style={{ left: 12, top: 56 }} />
    <View style={[styles.seal, { left: 64, top: 46, borderColor: colors.accent }]} />
    <Show p={pick} at={[0, 1]} style={[styles.seal, { left: 64, top: 46, borderColor: colors.accent, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }]}>
      <Ionicons name="star" size={8} color={colors.primaryText} />
    </Show>
  </Card>
);

/** Working, want to switch: today's role and the next one; choosing it sends the arrow across. */
const Switching: Scene = ({ build, pick, colors, dark }) => {
  const arrow = useAnimatedStyle(() => ({ transform: [{ translateX: 6 * pick.value }] }));
  const next = useAnimatedStyle(() => ({ borderColor: interpolateColor(pick.value, [0, 1], [colors.border, colors.primary]) }));
  return (
    <>
      <Show p={build} at={[0.05, 0.45]} style={{ position: 'absolute', left: 6, top: 18 }}>
        <Card colors={colors} dark={dark} style={{ left: 0, top: 0, width: 48, height: 48 }}>
          <Dot icon="briefcase" size={16} color={colors.textMuted} bg={colors.surfaceAlt} style={{ left: 7, top: 7 }} />
          <Line w={30} color={colors.border} style={{ left: 7, top: 29 }} />
          <Line w={20} color={colors.border} style={{ left: 7, top: 37 }} />
        </Card>
      </Show>
      <Show p={build} at={[0.35, 0.7]} style={{ position: 'absolute', left: 55, top: 34 }}>
        <Animated.View style={arrow}>
          <Ionicons name="arrow-forward" size={16} color={colors.primary} />
        </Animated.View>
      </Show>
      <Show p={build} at={[0.5, 0.95]} style={{ position: 'absolute', left: 76, top: 12 }}>
        <Animated.View style={[styles.card, { left: 0, top: 0, width: 48, height: 60, backgroundColor: colors.surface, borderWidth: 1.5 }, dark ? null : shadow('low'), next]}>
          <Dot icon="rocket" size={18} color={colors.primaryText} bg={colors.primary} style={{ left: 7, top: 7 }} />
          <Line w={32} color={colors.text} style={{ left: 7, top: 32, opacity: 0.75 }} />
          <Line w={22} color={colors.border} style={{ left: 7, top: 41 }} />
        </Animated.View>
      </Show>
    </>
  );
};

/** Looking for a job: a search finds matches; choosing it marks the best one. */
const Seeking: Scene = ({ build, pick, colors, dark }) => {
  const best = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(pick.value, [0, 1], [colors.primary, colors.success]) }));
  return (
    <>
      <Card colors={colors} dark={dark} style={{ left: 10, top: 6, width: 108, height: 18, borderRadius: 9 }}>
        <Ionicons name="search" size={10} color={colors.textMuted} style={{ position: 'absolute', left: 6, top: 3 }} />
        <Bar p={build} at={[0, 0.3]} w={44} h={4} fill={1} color={colors.border} track={colors.surface} style={{ left: 20, top: 6 }} />
      </Card>
      {[0, 1].map((i) => (
        <Show key={i} p={build} at={[0.3 + i * 0.2, 0.7 + i * 0.2]} style={{ position: 'absolute', left: 10, top: 30 + i * 26 }}>
          <Card colors={colors} dark={dark} style={{ left: 0, top: 0, width: 108, height: 22 }}>
            <View style={[styles.logo, { backgroundColor: i === 0 ? colors.primarySoft : colors.accentSoft }]} />
            <Line w={36} color={colors.text} style={{ left: 24, top: 5, opacity: 0.7 }} />
            <Line w={24} color={colors.border} style={{ left: 24, top: 12 }} />
            {i === 0 ? (
              <Animated.View style={[styles.score, best]}>
                <Text variant="tab" color={colors.primaryText} maxFontSizeMultiplier={1}>
                  {'92%'}
                </Text>
              </Animated.View>
            ) : (
              <Pill color={colors.primary} bg={colors.primarySoft} style={{ right: 4, top: 3 }}>
                {'78%'}
              </Pill>
            )}
          </Card>
        </Show>
      ))}
    </>
  );
};

// ---------- What's your highest education? ----------

/** School (10th / 12th): two board results tick in; choosing it fills the second. */
const EduSchool: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 20, top: 8, width: 88, height: 68 }}>
    {(['10', '12'] as const).map((grade, i) => (
      <Show key={grade} p={build} at={[0.1 + i * 0.3, 0.5 + i * 0.3]} style={{ position: 'absolute', left: 8, top: 9 + i * 28, width: 72, height: 22 }}>
        <Pill color={colors.primary} bg={colors.primarySoft} style={{ left: 0, top: 2 }}>
          {grade}
        </Pill>
        <Line w={22} color={colors.border} style={{ left: 28, top: 9 }} />
        <View style={[styles.tick, { borderColor: colors.success }]} />
        <Show p={i === 0 ? build : pick} at={i === 0 ? [0.45, 0.7] : [0, 1]} style={[styles.tick, { backgroundColor: colors.success, borderColor: colors.success }]}>
          <Ionicons name="checkmark" size={10} color={colors.primaryText} />
        </Show>
      </Show>
    ))}
  </Card>
);

/** Diploma: a rolled certificate unrolls; choosing it presses the seal. */
const EduDiploma: Scene = ({ build, pick, colors, dark }) => {
  const unroll = useAnimatedStyle(() => ({ width: 24 + 64 * stage(build.value, 0.05, 0.6) }));
  return (
    <>
      <Animated.View style={[styles.card, { left: 20, top: 14, height: 56, backgroundColor: colors.surface, borderColor: colors.border, overflow: 'hidden' }, dark ? null : shadow('low'), unroll]}>
        <Line w={44} color={colors.text} style={{ left: 22, top: 14, opacity: 0.75 }} />
        <Line w={32} color={colors.border} style={{ left: 28, top: 24 }} />
        <Line w={40} color={colors.border} style={{ left: 24, top: 32 }} />
      </Animated.View>
      <View style={[styles.roll, { left: 14, top: 10, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} />
      <View style={[styles.seal, { left: 84, top: 50, borderColor: colors.accent }]} />
      <Show p={pick} at={[0, 1]} style={[styles.seal, { left: 84, top: 50, borderColor: colors.accent, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }]}>
        <Ionicons name="ribbon" size={8} color={colors.primaryText} />
      </Show>
    </>
  );
};

/** Bachelor's degree: three years fill in under a cap; choosing it completes the degree. */
const EduBachelor: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 18, top: 10, width: 92, height: 64 }}>
    <Dot icon="school" size={22} color={colors.primaryText} bg={colors.primary} style={{ left: 35, top: 8 }} />
    {[0, 1, 2].map((i) => (
      <Bar key={i} p={i < 2 ? build : pick} at={i < 2 ? [0.25 + i * 0.25, 0.6 + i * 0.25] : [0, 1]} w={22} h={6} fill={1} color={colors.primary} track={colors.surfaceAlt} style={{ left: 10 + i * 25, top: 42 }} />
    ))}
  </Card>
);

/** Master's degree: the degree card, with a second one rising behind it when chosen. */
const EduMaster: Scene = ({ build, pick, colors, dark }) => {
  const behind = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * pick.value }] }));
  return (
    <>
      <Animated.View style={[styles.card, { left: 30, top: 10, width: 76, height: 56, backgroundColor: colors.primarySoft, borderColor: colors.border }, behind]} />
      <Card colors={colors} dark={dark} style={{ left: 22, top: 18, width: 84, height: 58 }}>
        <Dot icon="school" size={20} color={colors.primaryText} bg={colors.primary} style={{ left: 8, top: 8 }} />
        <Line w={36} color={colors.text} style={{ left: 34, top: 11, opacity: 0.75 }} />
        <Line w={24} color={colors.border} style={{ left: 34, top: 20 }} />
        {[0, 1].map((i) => (
          <Bar key={i} p={build} at={[0.3 + i * 0.3, 0.7 + i * 0.3]} w={30} h={6} fill={1} color={colors.primary} track={colors.surfaceAlt} style={{ left: 8 + i * 36, top: 40 }} />
        ))}
      </Card>
    </>
  );
};

/** Doctorate: a research paper whose chart draws upward; choosing it publishes it. */
const EduDoctorate: Scene = ({ build, pick, colors, dark }) => {
  const heights = [10, 16, 13, 22, 28];
  return (
    <Card colors={colors} dark={dark} style={{ left: 20, top: 6, width: 88, height: 72 }}>
      <Line w={48} color={colors.text} style={{ left: 8, top: 9, opacity: 0.75 }} />
      <Line w={32} color={colors.border} style={{ left: 8, top: 17 }} />
      {heights.map((h, i) => (
        <Show key={i} p={build} at={[0.2 + i * 0.12, 0.5 + i * 0.12]} style={{ position: 'absolute', left: 10 + i * 11, top: 62 - h, width: 7, height: h, borderRadius: 2, backgroundColor: i === heights.length - 1 ? colors.accent : colors.primary }} />
      ))}
      <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 66, top: 34 }}>
        <Dot icon="ribbon" size={18} color={colors.primaryText} bg={colors.success} style={{ left: 0, top: 0 }} />
      </Show>
    </Card>
  );
};

export const STATUS_SCENES: Record<CurrentStatus, Scene> = {
  school_student: School,
  college_student: College,
  recent_graduate: Graduate,
  working_switching: Switching,
  job_seeking: Seeking,
};

export const EDUCATION_SCENES: Record<EducationLevel, Scene> = { 1: EduSchool, 2: EduDiploma, 3: EduBachelor, 4: EduMaster, 5: EduDoctorate };

/** One answer's picture, `size` points tall. `index` is the tile's place, so the drawings follow the tiles in. */
export function QuizScene({ scene: Drawing, size, selected, index }: { scene: Scene; size: number; selected: boolean; index: number }) {
  const { colors, dark } = useTheme();
  const build = useSharedValue(0);
  const pick = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    build.set(withDelay(START_DELAY + index * motion.stagger, withTiming(1, { duration: motion.scene, easing: Easing.linear })));
    // Draws once, when the question opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    pick.set(withTiming(selected ? 1 : 0, { duration: motion.slow, easing: easeOut }));
  }, [selected, pick]);

  const k = size / H;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden pointerEvents="none" style={{ width: W * k, height: size }}>
      <View style={{ position: 'absolute', width: W, height: H, left: (W * k - W) / 2, top: (size - H) / 2, transform: [{ scale: k }] }}>
        <Drawing build={build} pick={pick} colors={colors} dark={dark} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', borderRadius: 8, borderWidth: 1 },
  frame: { position: 'absolute', left: 4, top: 4, right: 4, bottom: 4, borderRadius: 5, borderWidth: 1 },
  seal: { position: 'absolute', width: 16, height: 16, borderRadius: 8, borderWidth: 1.5 },
  roll: { position: 'absolute', width: 12, height: 64, borderRadius: 6, borderWidth: 1 },
  pill: { position: 'absolute', paddingHorizontal: 4, borderRadius: 999 },
  score: { position: 'absolute', right: 4, top: 3, paddingHorizontal: 4, borderRadius: 999 },
  logo: { position: 'absolute', left: 4, top: 4, width: 14, height: 14, borderRadius: 4 },
  tick: { position: 'absolute', right: 0, top: 3, width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
