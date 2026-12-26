import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { easeOut, PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { Art } from '@/components/ui/art';
import type { ArtName } from '@/components/ui/art-images';
import { haptic } from '@/components/ui/haptics';
import { tint } from '@/components/ui/picture-tile';
import { Text } from '@/components/ui/text';
import { shadow } from '@/theme/shadow';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { colorIndex, initials } from '../practice';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const CARD = 172;
const TILE = 64;

export type PracticeCard = {
  id: string;
  title: string;
  /** Second line, e.g. the company. */
  subtitle?: string | null;
  /** Last line: what the questions are based on, or when the interview is. */
  note: string;
  /** Draws attention to the note (an interview that is coming up). */
  urgent?: boolean;
  /** A picture, or else the company's initials. */
  art?: ArtName;
  testID?: string;
};

function Card({ card, index, selected, wide, onPress }: { card: PracticeCard; index: number; selected: boolean; wide: boolean; onPress: () => void }) {
  const { colors, dark } = useTheme();
  const scale = useSharedValue(1);
  const borderColor = selected ? colors.primary : colors.border;
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], borderColor: withTiming(borderColor, { duration: motion.fast }) }), [borderColor]);
  const letters = initials(card.subtitle ?? '');
  return (
    <Animated.View entering={FadeInRight.delay(index * motion.stagger * 2).duration(motion.slow).easing(easeOut)} style={wide ? null : styles.slot}>
      <AnimatedPressable
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
        onPressOut={() => scale.set(withTiming(1, pressTiming))}
        accessibilityRole="radio"
        accessibilityLabel={[card.title, card.subtitle, card.note].filter(Boolean).join(', ')}
        accessibilityState={{ checked: selected }}
        // The web build reads this, not accessibilityState.
        aria-checked={selected}
        style={[styles.card, { backgroundColor: colors.surface }, selected && !dark ? shadow('high', colors.primary) : null, animated]}
        testID={card.testID}
      >
        {selected ? <LinearGradient colors={[colors.primarySoft, colors.accentSoft]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.glow]} /> : null}
        <View style={styles.top}>
          {card.art || !letters ? (
            <Art name={card.art ?? 'briefcase'} size={TILE} />
          ) : (
            <View style={[styles.letters, { backgroundColor: tint(colors, colorIndex(card.subtitle ?? '')), borderColor: colors.border }]}>
              <Text variant="metricSmall" maxFontSizeMultiplier={1}>
                {letters}
              </Text>
            </View>
          )}
          {selected ? (
            <Animated.View entering={FadeIn.duration(motion.slow).easing(easeOut)}>
              <Ionicons name="checkmark-circle" size={iconSize.xl} color={colors.primary} />
            </Animated.View>
          ) : null}
        </View>
        <Text variant="button" numberOfLines={2}>
          {card.title}
        </Text>
        <View style={styles.bottom}>
          {card.subtitle ? (
            <Text variant="label" numberOfLines={1}>
              {card.subtitle}
            </Text>
          ) : null}
          {/* textMuted isn't AA on the selected card's tint. */}
          <Text variant="caption" color={card.urgent ? colors.primary : selected ? colors.text : colors.textMuted} numberOfLines={3}>
            {card.note}
          </Text>
        </View>
      </AnimatedPressable>
    </Animated.View>
  );
}

/** What to practise for, as cards to swipe through. They run to the edges of the screen and stop card by card. */
export function PracticeCards({ cards, selectedId, onSelect, label }: { cards: PracticeCard[]; selectedId: string; onSelect: (id: string) => void; label: string }) {
  const list = cards.map((c, i) => <Card key={c.id} card={c} index={i} selected={c.id === selectedId} wide={cards.length === 1} onPress={() => onSelect(c.id)} />);
  const group = { accessibilityRole: 'radiogroup', accessibilityLabel: label, testID: 'practice-cards' } as const;
  // On its own a card fills the row. Inside a sideways list it would grow with its text, off the screen.
  if (cards.length === 1) return <View {...group}>{list}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD + spacing.md}
      decelerationRate="fast"
      style={styles.bleed}
      contentContainerStyle={styles.list}
      {...group}
    >
      {list}
    </ScrollView>
  );
}

/** One line of what a round holds, joined to the next by a rail. */
export function StageRow({ art, title, body, count, last, index }: { art: ArtName; title: string; body: string; count: ReactNode; last: boolean; index: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stage}>
      <View style={styles.rail}>
        <View style={[styles.stageArt, { backgroundColor: tint(colors, index) }]}>
          <Art name={art} size={40} />
        </View>
        {last ? null : <View style={[styles.line, { backgroundColor: colors.border }]} />}
      </View>
      <View style={[styles.stageText, last ? null : styles.stageGap]}>
        <View style={styles.stageHead}>
          <Text variant="button" style={styles.flex}>
            {title}
          </Text>
          <Text variant="caption" muted>
            {count}
          </Text>
        </View>
        <Text variant="bodySmall" muted>
          {body}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Out to the screen's edges: the page's own side padding is xl.
  bleed: { marginHorizontal: -spacing.lg, marginVertical: -spacing.md },
  list: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  slot: { width: CARD },
  card: { flexGrow: 1, borderWidth: 2, borderRadius: radius.xl, padding: spacing.md, gap: spacing.sm },
  glow: { borderRadius: radius.xl - 2 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  letters: { width: TILE, height: TILE, borderRadius: radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexGrow: 1, justifyContent: 'flex-end', gap: spacing.xs },
  stage: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center' },
  stageArt: { width: 56, height: 56, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2 },
  stageText: { flex: 1, gap: spacing.xs, paddingTop: spacing.xs },
  stageGap: { paddingBottom: spacing.xl },
  stageHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
