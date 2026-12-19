import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { i18n } from '@/i18n';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import {
  answeredCount,
  firstUnansweredIndex,
  isAnswered,
  isComplete,
  SWIPE_CHOICES,
  undoTarget,
  withAnswer,
  withoutAnswer,
} from './interest-deck-logic';
import { SwipeCard, type SwipeCardHandle } from './interest-swipe-card';
import type { InterestCard, SwipeValue } from './types';

export type InterestSwipeDeckProps = {
  cards: InterestCard[];
  value: Record<string, SwipeValue>;
  onChange: (value: Record<string, SwipeValue>) => void;
  onComplete: () => void;
};

/** Cards rendered at once: the top one plus two peeking behind. */
const STACK_DEPTH = 3;
const BUTTON_ORDER: SwipeValue[] = [0, 2, 1];

/**
 * Tinder-style deck: swipe left = dislike (0), right = like (1), up = love (2),
 * with equivalent buttons and screen-reader actions. Undo steps back one card.
 */
export function InterestSwipeDeck({ cards, value, onChange, onComplete }: InterestSwipeDeckProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const reduceMotion = useReducedMotion();

  // Local copy so the deck advances instantly even before the parent re-renders;
  // re-synced whenever the parent passes a new value.
  const [answers, setAnswers] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setAnswers(value);
  }

  const [history, setHistory] = useState<string[]>([]);
  const [returning, setReturning] = useState<{ id: string; from: SwipeValue } | null>(null);
  const [width, setWidth] = useState(340);
  const [reviewOpen, setReviewOpen] = useState(false);
  const topCard = useRef<SwipeCardHandle>(null);

  const index = firstUnansweredIndex(cards, answers);
  const done = isComplete(cards, answers);
  const total = cards.length;
  const visible = cards.slice(index, index + STACK_DEPTH);
  const undoId = undoTarget(cards, answers, history);

  // The card's gesture calls back from the UI thread; keep that callback stable
  // and pointed at the latest state.
  const latest = useRef({ answers, cards, onChange, onComplete });
  useEffect(() => {
    latest.current = { answers, cards, onChange, onComplete };
  });

  const commit = useCallback((id: string, v: SwipeValue) => {
    const { answers: prev, cards: deck, onChange: change, onComplete: complete } = latest.current;
    const next = withAnswer(prev, id, v);
    latest.current = { ...latest.current, answers: next };
    if (v === 2) haptic.success();
    else haptic.tap();
    setAnswers(next);
    setHistory((h) => [...h, id]);
    setReturning(null);
    change(next);
    const upcoming = deck[firstUnansweredIndex(deck, next)];
    // Translated at call time: this callback is stable across renders.
    const answer = i18n.t(`onboarding:deck.choice.${SWIPE_CHOICES[v].key}.button`);
    AccessibilityInfo.announceForAccessibility(
      upcoming
        ? i18n.t('onboarding:deck.announceNext', { answer, next: i18n.t(`onboarding:interests.cards.${upcoming.id}`) })
        : i18n.t('onboarding:deck.announceDone', { answer }),
    );
    if (isComplete(deck, next)) complete();
  }, []);

  const undo = () => {
    if (!undoId) return;
    const prevValue = answers[undoId];
    const next = withoutAnswer(answers, undoId);
    haptic.tap();
    setAnswers(next);
    setHistory((h) => h.slice(0, Math.max(0, h.lastIndexOf(undoId))));
    setReturning({ id: undoId, from: prevValue });
    onChange(next);
    const card = cards.find((c) => c.id === undoId);
    if (card) AccessibilityInfo.announceForAccessibility(t('deck.undone', { text: t(`interests.cards.${card.id}`) }));
  };

  const choose = (v: SwipeValue) => {
    if (done || !visible[0]) return;
    topCard.current?.fling(v);
  };

  const changeAnswer = (id: string, v: SwipeValue) => {
    haptic.tap();
    const next = withAnswer(answers, id, v);
    setAnswers(next);
    onChange(next);
  };

  if (total === 0) return null;

  const progress = { current: done ? total : index + 1, total };

  return (
    <View style={styles.wrap}>
      <View style={styles.progressRow}>
        <Text variant="label" muted accessibilityRole="text" accessibilityLabel={t('deck.progressA11y', progress)} testID="deck-progress">
          {t('deck.progress', progress)}
        </Text>
        <ProgressBar fraction={answeredCount(cards, answers) / total} />
      </View>

      {done ? (
        <DoneState
          cards={cards}
          answers={answers}
          reviewOpen={reviewOpen}
          onToggleReview={() => setReviewOpen((o) => !o)}
          onChangeAnswer={changeAnswer}
        />
      ) : (
        <View style={styles.stack} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
          {[...visible].reverse().map((card) => {
            const position = visible.indexOf(card);
            return (
              <SwipeCard
                key={card.id}
                ref={position === 0 ? topCard : undefined}
                card={card}
                position={position}
                width={width}
                reduceMotion={reduceMotion}
                returningFrom={returning?.id === card.id ? returning.from : undefined}
                label={t('deck.cardA11y', { current: index + 1 + position, total, text: t(`interests.cards.${card.id}`) })}
                onDecided={(v) => commit(card.id, v)}
              />
            );
          })}
        </View>
      )}

      {!done ? (
        <View style={styles.buttons}>
          {BUTTON_ORDER.map((v) => (
            <ChoiceButton key={v} value={v} onPress={() => choose(v)} big={v === 2} />
          ))}
        </View>
      ) : null}

      <Pressable
        onPress={undo}
        disabled={!undoId}
        accessibilityRole="button"
        accessibilityLabel={t('deck.undoA11y')}
        accessibilityState={{ disabled: !undoId }}
        hitSlop={8}
        style={({ pressed }) => [styles.undo, { opacity: !undoId ? 0.35 : pressed ? 0.6 : 1 }]}
        testID="deck-undo"
      >
        <Text variant="label" color={colors.primary}>
          {t('deck.undo')}
        </Text>
      </Pressable>
    </View>
  );
}

function ProgressBar({ fraction }: { fraction: number }) {
  const { colors } = useTheme();
  const fill = useAnimatedStyle(() => ({ width: withTiming(`${Math.round(fraction * 100)}%`, { duration: 250 }) }), [fraction]);
  return (
    <View style={[styles.bar, { backgroundColor: colors.surfaceAlt }]} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.barFill, { backgroundColor: colors.primary }, fill]} />
    </View>
  );
}

function ChoiceButton({ value, onPress, big }: { value: SwipeValue; onPress: () => void; big?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const meta = SWIPE_CHOICES[value];
  const label = t(`deck.choice.${meta.key}.button`);
  const size = big ? 72 : 60;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`deck-choice-${value}`}
      style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
    >
      <View
        style={[
          styles.choiceCircle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: big ? colors.primarySoft : colors.surface,
            borderColor: big ? colors.primary : colors.border,
          },
        ]}
      >
        <Text style={{ fontSize: big ? 32 : 26, lineHeight: big ? 40 : 32 }} maxFontSizeMultiplier={1.2}>
          {meta.emoji}
        </Text>
      </View>
      <Text variant="caption" center numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

function DoneState({
  cards,
  answers,
  reviewOpen,
  onToggleReview,
  onChangeAnswer,
}: {
  cards: InterestCard[];
  answers: Record<string, SwipeValue>;
  reviewOpen: boolean;
  onToggleReview: () => void;
  onChangeAnswer: (id: string, v: SwipeValue) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const loved = cards.filter((c) => answers[c.id] === 2).length;
  return (
    <Animated.View entering={FadeIn.duration(250)} style={[styles.done, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.doneHead} accessible accessibilityRole="header">
        <Text style={styles.doneEmoji} importantForAccessibility="no">
          {'🎉'}
        </Text>
        <Text variant="heading" center>
          {t('deck.done.title')}
        </Text>
        <Text muted center>
          {loved ? t('deck.done.summaryLoved', { total: cards.length, loved }) : t('deck.done.summary', { total: cards.length })}
        </Text>
      </View>
      <Pressable
        onPress={onToggleReview}
        accessibilityRole="button"
        accessibilityState={{ expanded: reviewOpen }}
        style={({ pressed }) => [styles.reviewToggle, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
        testID="deck-review"
      >
        <Text variant="label" color={colors.primary}>
          {reviewOpen ? t('deck.done.hide') : t('deck.done.review')}
        </Text>
      </Pressable>
      {reviewOpen ? (
        <View style={styles.review}>
          {cards.map((c, i) => (
            <Animated.View key={c.id} entering={FadeInDown.delay(i * 20).duration(180)} style={[styles.reviewRow, { borderColor: colors.border }]}>
              <Text style={styles.reviewEmoji} importantForAccessibility="no">
                {c.emoji}
              </Text>
              <Text variant="caption" style={styles.flex}>
                {t(`interests.cards.${c.id}`)}
              </Text>
              <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={t(`interests.cards.${c.id}`)}>
                {([0, 1, 2] as SwipeValue[]).map((v) => {
                  const on = isAnswered(answers, c.id) && answers[c.id] === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => onChangeAnswer(c.id, v)}
                      accessibilityRole="radio"
                      accessibilityLabel={t(`deck.choice.${SWIPE_CHOICES[v].key}.button`)}
                      accessibilityState={{ checked: on }}
                      hitSlop={4}
                      style={[styles.segmentBtn, { backgroundColor: on ? colors.primarySoft : 'transparent', borderColor: on ? colors.primary : colors.border }]}
                    >
                      <Text maxFontSizeMultiplier={1.2} style={{ opacity: on ? 1 : 0.45 }}>
                        {SWIPE_CHOICES[v].emoji}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  flex: { flex: 1 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bar: { flex: 1, height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill },
  stack: { paddingBottom: spacing.xl, paddingTop: spacing.xs },
  buttons: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-start' },
  choice: { alignItems: 'center', gap: spacing.xs, width: 96 },
  choiceCircle: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  undo: { alignSelf: 'center', minHeight: 44, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  done: { borderRadius: radius.xl, borderWidth: 1, padding: spacing.xl, gap: spacing.lg },
  doneHead: { alignItems: 'center', gap: spacing.sm },
  doneEmoji: { fontSize: 48, lineHeight: 58 },
  reviewToggle: { alignSelf: 'center', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.xl, minHeight: 44, justifyContent: 'center' },
  review: { gap: spacing.sm },
  reviewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  reviewEmoji: { fontSize: 22, lineHeight: 28 },
  segment: { flexDirection: 'row', gap: 4 },
  segmentBtn: { width: 40, height: 40, borderRadius: radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
