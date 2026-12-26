import { useEffect, useImperativeHandle, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { glide } from '@/components/ui/calm-motion';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { shadow } from '@/theme/shadow';
import { useTheme } from '@/theme/use-theme';
import { decideSwipe, SWIPE_DISTANCE_RATIO } from './interest-deck-logic';
import { ACTIVITY_SCENES } from './quiz/scenes/activities';
import { ScenePlayer } from './quiz/scenes/kit';
import type { InterestCard, SwipeValue } from './types';

export type SwipeCardHandle = { fling: (value: SwipeValue) => void };

/** Each card behind the top one sits this much lower and smaller. */
const PEEK_OFFSET = 12;
const PEEK_SCALE = 0.05;
const FLY_MS = motion.slow;
const FADE_MS = motion.fast;
const MAX_ROTATION_DEG = 12;
/** Diameter of the circle behind the activity's picture. */
/** Height of the drawing that acts out the activity, and of the panel it plays on. */
const SCENE = 132;
const PANEL = SCENE + 24;

type Props = {
  ref?: Ref<SwipeCardHandle>;
  card: InterestCard;
  /** 0 = top (interactive), 1–2 = peeking behind. */
  position: number;
  width: number;
  reduceMotion: boolean;
  /** Set when Undo brings this card back: it re-enters from where it left. */
  returningFrom?: SwipeValue;
  label: string;
  onDecided: (value: SwipeValue) => void;
};

export function SwipeCard({ ref, card, position, width, reduceMotion, returningFrom, label, onDecided }: Props) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('onboarding');
  const isTop = position === 0;
  const offscreenX = width * 1.5;
  const offscreenY = width * 1.8;

  const tx = useSharedValue(reduceMotion ? 0 : returningFrom === 1 ? offscreenX : returningFrom === 0 ? -offscreenX : 0);
  const ty = useSharedValue(reduceMotion ? 0 : returningFrom === 2 ? -offscreenY : 0);
  const opacity = useSharedValue(returningFrom !== undefined && reduceMotion ? 0 : 1);
  const stackY = useSharedValue(position * PEEK_OFFSET);
  const stackScale = useSharedValue(1 - position * PEEK_SCALE);
  const flying = useSharedValue(false);

  // Undo: glide (or fade) back into place.
  useEffect(() => {
    if (returningFrom === undefined) return;
    if (reduceMotion) opacity.set(withTiming(1, { duration: FADE_MS }));
    else {
      tx.set(withTiming(0, glide));
      ty.set(withTiming(0, glide));
    }
  }, [returningFrom, reduceMotion, opacity, tx, ty]);

  // Move up the stack when the card in front leaves.
  useEffect(() => {
    const duration = reduceMotion ? 0 : motion.base;
    stackY.set(withTiming(position * PEEK_OFFSET, { duration }));
    stackScale.set(withTiming(1 - position * PEEK_SCALE, { duration }));
  }, [position, reduceMotion, stackY, stackScale]);

  const fling = (value: SwipeValue) => {
    'worklet';
    if (flying.get()) return;
    flying.set(true);
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onDecided, value);
      else flying.set(false);
    };
    if (reduceMotion) {
      opacity.set(withTiming(0, { duration: FADE_MS }, done));
      return;
    }
    const easing = Easing.out(Easing.quad);
    if (value === 2) {
      tx.set(withTiming(tx.get() * 0.5, { duration: FLY_MS, easing }));
      ty.set(withTiming(-offscreenY, { duration: FLY_MS, easing }, done));
    } else {
      tx.set(withTiming(value === 1 ? offscreenX : -offscreenX, { duration: FLY_MS, easing }, done));
      ty.set(withTiming(ty.get() + 40, { duration: FLY_MS, easing }));
    }
  };

  useImperativeHandle(ref, () => ({ fling: (v: SwipeValue) => scheduleOnUI(fling, v) }));

  const pan = usePanGesture({
    enabled: isTop,
    activeOffsetX: [-10, 10],
    activeOffsetY: -10, // upward drags start the gesture...
    failOffsetY: 24, // ...downward ones hand over to the page scroll
    onUpdate: (e) => {
      'worklet';
      if (flying.get()) return;
      tx.set(e.translationX);
      ty.set(e.translationY > 0 ? e.translationY * 0.3 : e.translationY);
    },
    onDeactivate: (e) => {
      'worklet';
      if (flying.get()) return;
      const decision = decideSwipe(e.translationX, e.translationY, e.velocityX, e.velocityY, width);
      if (decision !== null) fling(decision);
      else {
        tx.set(withTiming(0, glide));
        ty.set(withTiming(0, glide));
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => {
    const rotate = reduceMotion
      ? 0
      : interpolate(tx.value, [-width, 0, width], [-MAX_ROTATION_DEG, 0, MAX_ROTATION_DEG], Extrapolation.CLAMP);
    return {
      opacity: opacity.value,
      transform: [
        { translateX: tx.value },
        { translateY: ty.value + stackY.value },
        { rotate: `${rotate}deg` },
        { scale: stackScale.value },
      ],
    };
  });

  const threshold = width * SWIPE_DISTANCE_RATIO;
  const likeStyle = useAnimatedStyle(() => ({
    opacity: Math.abs(tx.value) >= Math.abs(ty.value) ? interpolate(tx.value, [12, threshold], [0, 1], Extrapolation.CLAMP) : 0,
  }));
  const nopeStyle = useAnimatedStyle(() => ({
    opacity: Math.abs(tx.value) >= Math.abs(ty.value) ? interpolate(-tx.value, [12, threshold], [0, 1], Extrapolation.CLAMP) : 0,
  }));
  const loveStyle = useAnimatedStyle(() => ({
    opacity: -ty.value > Math.abs(tx.value) ? interpolate(-ty.value, [12, threshold * 0.85], [0, 1], Extrapolation.CLAMP) : 0,
  }));

  // Stamps are text on the card's surface: AA text colours, not fills.
  const like = colors.success;
  const nope = colors.danger;
  const love = colors.accentText;

  const body = (
    <Animated.View
      style={[
        styles.card,
        isTop ? styles.top : styles.behind,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          zIndex: 10 - position,
        },
        dark ? null : shadow(isTop ? 'high' : 'low', colors.text),
        cardStyle,
      ]}
      pointerEvents={isTop ? 'auto' : 'none'}
      accessible={isTop}
      accessibilityElementsHidden={!isTop}
      importantForAccessibility={isTop ? 'yes' : 'no-hide-descendants'}
      accessibilityLabel={label}
      accessibilityHint={t('deck.cardHint')}
      accessibilityActions={[
        { name: 'like', label: t('deck.choice.like.button') },
        { name: 'dislike', label: t('deck.choice.nope.button') },
        { name: 'love', label: t('deck.choice.love.button') },
      ]}
      onAccessibilityAction={(e) => {
        const v: SwipeValue | undefined = ({ like: 1, dislike: 0, love: 2 } as const)[e.nativeEvent.actionName as 'like'];
        if (v !== undefined) scheduleOnUI(fling, v);
      }}
      testID={isTop ? 'interest-card-top' : undefined}
    >
      <View style={styles.content}>
        <View style={[styles.art, { backgroundColor: colors.primarySoft }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {/* Acts out the activity once, when the card comes to the top. */}
          <ScenePlayer scene={ACTIVITY_SCENES[card.id]} size={SCENE} play={isTop} duration={motion.story} />
        </View>
        <Text variant="heading" center>
          {t(`interests.cards.${card.id}`)}
        </Text>
      </View>
      <Text variant="caption" muted center>
        {t('deck.swipeHint')}
      </Text>

      {isTop ? (
        <>
          <Stamp text={t('deck.choice.like.stamp')} color={like} style={[styles.stampLeft, likeStyle]} rotate="-14deg" />
          <Stamp text={t('deck.choice.nope.stamp')} color={nope} style={[styles.stampRight, nopeStyle]} rotate="14deg" />
          <Stamp text={t('deck.choice.love.stamp')} color={love} style={[styles.stampBottom, loveStyle]} rotate="-6deg" />
        </>
      ) : null}
    </Animated.View>
  );

  return isTop ? (
    <GestureDetector gesture={pan} userSelect="none" touchAction="pan-y">
      {body}
    </GestureDetector>
  ) : (
    body
  );
}

function Stamp({ text, color, style, rotate }: { text: string; color: string; style: object; rotate: string }) {
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[styles.stamp, { borderColor: color, transform: [{ rotate }] }, style]}
    >
      <Text variant="title" color={color} style={styles.stampText} maxFontSizeMultiplier={1.2}>
        {text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    paddingTop: spacing.xxxl,
    gap: spacing.lg,
    transformOrigin: 'bottom',
    ...(Platform.OS === 'web' ? { cursor: 'grab' } : null),
  } as object,
  top: { minHeight: 340 },
  // Same box as the top card (the deck's stack padding is xs top, xl bottom).
  behind: { position: 'absolute', left: 0, right: 0, top: spacing.xs, bottom: spacing.xl, overflow: 'hidden' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  art: { alignSelf: 'stretch', height: PANEL, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stamp: { position: 'absolute', borderWidth: 3, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  stampText: { letterSpacing: 2 },
  stampLeft: { top: spacing.xl, left: spacing.xl },
  stampRight: { top: spacing.xl, right: spacing.xl },
  stampBottom: { bottom: spacing.xxxl + spacing.lg, alignSelf: 'center' },
});
