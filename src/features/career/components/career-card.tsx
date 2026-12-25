import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { easeOut, PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { Art } from '@/components/ui/art';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import type { CareerFitResult, Role } from '@/features/onboarding/types';
import { iconSize, minTouch, motion, radius, spacing, typography } from '@/theme/tokens';
import { shadow } from '@/theme/shadow';
import { useTheme } from '@/theme/use-theme';
import { familyArt } from '../family-art';
import { familyLabel, formatLpa, humanizeSlug } from './format';
import { FitBreakdown } from './fit-breakdown';
import { FitRing } from './fit-ring';
import { SkillChips } from './skill-chips';

type Props = {
  result: CareerFitResult;
  rank: number; // 0-based
  onChoose: (role: Role) => void;
  busy: boolean; // this card is saving
  error?: string | null; // why saving this card's choice failed
  disabled: boolean; // another card is saving
  enterDelay?: number;
  initiallyExpanded?: boolean;
  /** This is the person's current goal (revisiting after onboarding). */
  current?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function CareerCard({ result, rank, onChoose, busy, error, disabled, enterDelay = 0, initiallyExpanded = false, current = false }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const { role, score } = result;
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [confirming, setConfirming] = useState(false);
  const pressScale = useSharedValue(1);
  const chevron = useSharedValue(initiallyExpanded ? 1 : 0);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressScale.value }] }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevron.value * 180}deg` }] }));

  const name = (slug: string) => role.skills.find((s) => s.skillSlug === slug)?.name ?? humanizeSlug(slug);
  const salary = formatLpa(role.salaryMinInr, role.salaryMaxInr);
  const top = rank === 0;

  function toggle() {
    haptic.tap();
    const next = !expanded;
    setExpanded(next);
    chevron.set(withTiming(next ? 1 : 0, { duration: motion.base }));
  }

  return (
    <Animated.View
      entering={FadeInDown.delay(enterDelay).duration(motion.slow).easing(easeOut)}
      layout={LinearTransition.duration(motion.slow).easing(easeOut)}
      testID={`career-card-${role.id}`}
    >
      <Card padding="md" style={top ? [styles.topCard, { borderColor: colors.primary }, shadow('high', colors.primary)] : undefined}>
        <View
          style={styles.header}
          accessible
          accessibilityLabel={
            salary
              ? t('card.a11yWithSalary', { title: role.title, score, salary: salary.replace('–', ' to ') })
              : t('card.a11y', { title: role.title, score })
          }
        >
          <FitRing score={score} delay={enterDelay + motion.fast} size={top ? 80 : 72} />
          <View style={styles.headerText}>
            <View style={styles.badges}>
              {current ? <Chip label={t('card.yourGoal')} selected /> : null}
              {top && !current ? <Chip label={t('card.bestMatch')} selected /> : null}
              <Chip label={familyLabel(role.family)} tone="brand" />
            </View>
            <Text variant="heading">{role.title}</Text>
            {salary ? (
              <View style={styles.salaryRow}>
                <Text variant="label">{salary}</Text>
                <Text variant="caption" muted>
                  {t('card.salaryNote')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {role.summary ? (
          <View style={styles.summary}>
            <Art name={familyArt(role.family)} size={64} />
            <Text muted variant="bodySmall" style={styles.flex}>
              {role.summary}
            </Text>
          </View>
        ) : null}

        {result.reasons[0] ? (
          <View style={styles.headline}>
            <View style={styles.labelIcon} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Ionicons name="sparkles" size={iconSize.sm} color={colors.accentText} />
            </View>
            <Text variant="label" style={styles.flex}>
              {result.reasons[0]}
            </Text>
          </View>
        ) : null}

        <AnimatedPressable
          onPress={toggle}
          onPressIn={() => pressScale.set(withTiming(PRESSED_SCALE, pressTiming))}
          onPressOut={() => pressScale.set(withTiming(1, pressTiming))}
          accessibilityRole="button"
          accessibilityLabel={t('card.why')}
          accessibilityState={{ expanded }}
          style={[styles.toggle, { backgroundColor: colors.surfaceAlt }, pressStyle]}
          testID={`why-${role.id}`}
        >
          <Text variant="label" color={colors.primary}>
            {t('card.why')}
          </Text>
          <Animated.View style={chevronStyle}>
            <Ionicons name="chevron-down" size={iconSize.md} color={colors.primary} />
          </Animated.View>
        </AnimatedPressable>

        {expanded ? (
          <Animated.View entering={FadeIn.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} style={styles.why}>
            <FitBreakdown components={result.components} />
            <View style={styles.reasons}>
              {result.reasons.map((r) => (
                <View key={r} style={styles.reason}>
                  <View style={styles.captionIcon} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />
                  </View>
                  <Text variant="caption" style={styles.flex}>
                    {r}
                  </Text>
                </View>
              ))}
            </View>
            {result.matchedSkills.length > 0 ? (
              <View style={styles.section}>
                <Text variant="label" muted>
                  {t('card.skillsHave')}
                </Text>
                <SkillChips names={result.matchedSkills.map(name)} variant="have" />
              </View>
            ) : null}
            {result.missingSkills.length > 0 ? (
              <View style={styles.section}>
                <Text variant="label" muted>
                  {t('card.skillsLearn')}
                </Text>
                <SkillChips names={result.missingSkills.map(name)} variant="learn" />
              </View>
            ) : null}
          </Animated.View>
        ) : null}

        {confirming ? (
          <Animated.View entering={FadeIn.duration(motion.fast)} style={[styles.confirm, { backgroundColor: colors.primarySoft }]}>
            <Text variant="label" accessibilityRole="header">
              {t('card.confirmTitle', { title: role.title })}
            </Text>
            {/* Tinted panel: body text uses colors.text, not textMuted. */}
            <Text variant="caption">
              {t('card.confirmBody')}
            </Text>
            <ErrorBanner message={error ?? null} />
            <View style={styles.confirmRow}>
              <View style={styles.flex}>
                <Button title={t('card.notNow')} variant="secondary" onPress={() => setConfirming(false)} disabled={busy} />
              </View>
              <View style={styles.flex}>
                <Button title={t('card.yesChoose')} onPress={() => onChoose(role)} loading={busy} disabled={disabled} testID={`confirm-${role.id}`} />
              </View>
            </View>
          </Animated.View>
        ) : current ? (
          <View style={styles.currentRow}>
            <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              {t('card.isYourGoal')}
            </Text>
          </View>
        ) : (
          <Button
            title={t('card.choose')}
            variant={rank < 3 ? 'primary' : 'secondary'}
            onPress={() => setConfirming(true)}
            disabled={disabled || busy}
            testID={`choose-${role.id}`}
          />
        )}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  currentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: minTouch },
  topCard: { borderWidth: 1.5 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  headerText: { flex: 1, gap: spacing.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  salaryRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  headline: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  // Icon boxes one text line tall, so the icon sits centred on the first line.
  labelIcon: { height: typography.label.lineHeight, justifyContent: 'center' },
  captionIcon: { height: typography.caption.lineHeight, justifyContent: 'center' },
  flex: { flex: 1 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTouch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  why: { gap: spacing.lg, paddingTop: spacing.xs },
  reasons: { gap: spacing.sm },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  section: { gap: spacing.sm },
  confirm: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  confirmRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
