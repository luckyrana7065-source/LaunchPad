import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import type { CareerFitResult } from '@/features/onboarding/types';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { familyLabel, formatLpa, humanizeSlug } from './format';
import { FitBreakdown } from './fit-breakdown';
import { FitRing } from './fit-ring';
import { SkillChips } from './skill-chips';

type Props = {
  result: CareerFitResult;
  rank: number; // 0-based
  skillNames: Record<string, string>;
  onChoose: (roleId: string) => void;
  busy: boolean; // this card is saving
  error?: string | null; // why saving this card's choice failed
  disabled: boolean; // another card is saving
  enterDelay?: number;
  initiallyExpanded?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const spring = { damping: 15, stiffness: 400 };

export function CareerCard({ result, rank, skillNames, onChoose, busy, error, disabled, enterDelay = 0, initiallyExpanded = false }: Props) {
  const { colors } = useTheme();
  const { role, score } = result;
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [confirming, setConfirming] = useState(false);
  const pressScale = useSharedValue(1);
  const chevron = useSharedValue(initiallyExpanded ? 1 : 0);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressScale.value }] }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevron.value * 180}deg` }] }));

  const name = (slug: string) => skillNames[slug] ?? humanizeSlug(slug);
  const salary = formatLpa(role.salaryMinInr, role.salaryMaxInr);
  const top = rank === 0;

  function toggle() {
    haptic.tap();
    const next = !expanded;
    setExpanded(next);
    chevron.set(withTiming(next ? 1 : 0, { duration: 200 }));
  }

  return (
    <Animated.View
      entering={FadeInDown.delay(enterDelay).springify().damping(18)}
      layout={LinearTransition.springify().damping(20)}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: top ? colors.primary : colors.border },
        top && styles.topCard,
        top && { shadowColor: colors.primary },
      ]}
      testID={`career-card-${role.id}`}
    >
      <View
        style={styles.header}
        accessible
        accessibilityLabel={`${role.title}, ${score} percent fit${salary ? `, indicative salary ${salary.replace('–', ' to ')}` : ''}`}
      >
        <FitRing score={score} delay={enterDelay + 150} size={top ? 80 : 72} />
        <View style={styles.headerText}>
          <View style={styles.badges}>
            {top ? (
              <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                <Text variant="caption" color={colors.primaryText} style={styles.badgeText}>
                  Best match
                </Text>
              </View>
            ) : null}
            <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
              <Text variant="caption" color={colors.primary} style={styles.badgeText}>
                {familyLabel(role.family)}
              </Text>
            </View>
          </View>
          <Text variant="heading" numberOfLines={2}>
            {role.title}
          </Text>
          {salary ? (
            <View style={styles.salaryRow}>
              <Text variant="label">{salary}</Text>
              <Text variant="caption" muted style={styles.indicative}>
                indicative · entry level
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {role.summary ? (
        <Text muted variant="caption" style={styles.summary}>
          {role.summary}
        </Text>
      ) : null}

      {result.reasons[0] ? (
        <View style={styles.headline}>
          <Ionicons name="sparkles" size={14} color={colors.accent} style={styles.iconNudge} />
          <Text variant="label" style={styles.flex}>
            {result.reasons[0]}
          </Text>
        </View>
      ) : null}

      <AnimatedPressable
        onPress={toggle}
        onPressIn={() => pressScale.set(withSpring(0.98, spring))}
        onPressOut={() => pressScale.set(withSpring(1, spring))}
        accessibilityRole="button"
        accessibilityLabel="Why this fits you"
        accessibilityState={{ expanded }}
        style={[styles.toggle, { backgroundColor: colors.surfaceAlt }, pressStyle]}
        testID={`why-${role.id}`}
      >
        <Text variant="label" color={colors.primary}>
          Why this fits you
        </Text>
        <Animated.View style={chevronStyle}>
          <Ionicons name="chevron-down" size={18} color={colors.primary} />
        </Animated.View>
      </AnimatedPressable>

      {expanded ? (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.why}>
          <FitBreakdown components={result.components} />
          <View style={styles.reasons}>
            {result.reasons.map((r) => (
              <View key={r} style={styles.reason}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} style={styles.iconNudge} />
                <Text variant="caption" style={styles.flex}>
                  {r}
                </Text>
              </View>
            ))}
          </View>
          {result.matchedSkills.length > 0 ? (
            <View style={styles.section}>
              <Text variant="label" muted>
                Skills you have
              </Text>
              <SkillChips names={result.matchedSkills.map(name)} variant="have" />
            </View>
          ) : null}
          {result.missingSkills.length > 0 ? (
            <View style={styles.section}>
              <Text variant="label" muted>
                Skills to learn
              </Text>
              <SkillChips names={result.missingSkills.map(name)} variant="learn" />
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      {confirming ? (
        <Animated.View entering={FadeIn.duration(180)} style={[styles.confirm, { backgroundColor: colors.primarySoft }]}>
          <Text variant="label">Make {role.title} your goal?</Text>
          <Text variant="caption" muted>
            We’ll build your skill plan, résumé and practice around it. You can change it anytime.
          </Text>
          <ErrorBanner message={error ?? null} />
          <View style={styles.confirmRow}>
            <View style={styles.flex}>
              <Button title="Not now" variant="secondary" onPress={() => setConfirming(false)} disabled={busy} />
            </View>
            <View style={styles.flex}>
              <Button title="Yes, choose" onPress={() => onChoose(role.id)} loading={busy} disabled={disabled} testID={`confirm-${role.id}`} />
            </View>
          </View>
        </Animated.View>
      ) : (
        <Button
          title="Choose this path"
          variant={rank < 3 ? 'primary' : 'secondary'}
          onPress={() => setConfirming(true)}
          disabled={disabled || busy}
          testID={`choose-${role.id}`}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  topCard: { borderWidth: 1.5, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  headerText: { flex: 1, gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  badgeText: { fontWeight: '700', fontSize: 11, lineHeight: 16 },
  salaryRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  indicative: { fontSize: 11, lineHeight: 14 },
  summary: { fontSize: 14, lineHeight: 20 },
  headline: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  iconNudge: { marginTop: 2 },
  flex: { flex: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radius.md },
  why: { gap: spacing.lg, paddingTop: spacing.xs },
  reasons: { gap: spacing.sm },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  section: { gap: spacing.sm },
  confirm: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  confirmRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
