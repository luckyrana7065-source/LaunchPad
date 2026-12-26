import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { announce } from '@/components/ui/announce';
import { Art } from '@/components/ui/art';
import type { ArtName } from '@/components/ui/art-images';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { nextEventText } from '@/features/jobs/components/next-event';
import type { NextStep } from '@/features/sprints/plan';
import { shadow } from '@/theme/shadow';
import { iconSize, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { answerFollowUp, type FollowUpAction } from './follow-up';

type Look = { art: ArtName; title: string; body: string; go: () => void };

/** A number under the hero: "4 · Day streak". */
export type HeroStat = { value: number; label: string };

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Home's hero: the one thing most worth doing now, on the brand gradient, with a 3D picture and a
 * white button. Under it, a glass strip with the person's numbers (streak, applied, interviews),
 * which opens their jobs. Two separate buttons, so a screen reader reaches both.
 */
export function NextStepCard({ step, stats, onStats, statsLabel }: { step: NextStep; stats?: HeroStat[]; onStats?: () => void; statsLabel?: string }) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const { t } = useTranslation('sprints');
  const look = ((): Look => {
    switch (step.kind) {
      case 'resume':
        return { art: 'document', title: t('home.resumeTitle'), body: t('home.resumeBody'), go: () => router.push('/(app)/resume/new') };
      case 'interview':
        return {
          art: 'mic',
          title: t('home.interviewTitle'),
          body: step.company ? t('home.interviewBody', { role: step.title, company: step.company }) : t('home.interviewBodyNoCompany', { role: step.title }),
          go: () => router.navigate({ pathname: '/(app)/(tabs)/interview', params: { jobId: step.jobId } }),
        };
      case 'followUp':
        return {
          art: 'bell',
          title: t('home.followUpTitle'),
          body: step.company ? `${step.title} · ${step.company}` : step.title,
          go: () => router.push({ pathname: '/(app)/jobs/[id]', params: { id: step.jobId } }),
        };
      case 'deadline': {
        return {
          art: 'clock',
          title: t('home.deadlineTitle'),
          body: [nextEventText({ kind: 'deadline', at: step.at, overdue: false }), step.title, step.company].filter(Boolean).join(' · '),
          go: () => router.push({ pathname: '/(app)/jobs/[id]', params: { id: step.jobId } }),
        };
      }
      case 'sprint': {
        const skill = step.skill;
        return {
          art: 'bolt',
          title: skill ? t('home.sprintTitle', { skill: skill.name }) : t('home.sprintTitleAny'),
          body: step.resume
            ? t('hub.continue')
            : skill
              ? t('home.sprintBody', { minutes: step.minutes, level: t(`level.${skill.level}` as 'level.0') })
              : t('home.sprintBodyAny', { minutes: step.minutes }),
          go: () => router.push({ pathname: '/(app)/sprint', params: skill ? { skillId: skill.skillId } : {} }),
        };
      }
      case 'scan':
        return { art: 'phone', title: t('home.scanTitle'), body: t('home.scanBody'), go: () => router.push('/(app)/jobs/scan') };
      case 'done':
        return { art: 'trophy', title: t('home.doneTitle'), body: t('home.doneBody'), go: () => router.push('/(app)/sprint') };
    }
  })();
  const card = (
    <Animated.View style={[styles.hero, shadow('high', colors.primaryStrong), pressed]}>
      <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* Two soft light circles: depth without a picture behind the text. */}
      <View style={[styles.orb, styles.orbBig, { backgroundColor: colors.heroGlass }]} />
      <View style={[styles.orb, styles.orbSmall, { backgroundColor: colors.heroGlass }]} />
      <AnimatedPressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${t('home.sectionTitle')}: ${look.title}`}
        accessibilityHint={look.body}
        onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
        onPressOut={() => scale.set(withTiming(1, pressTiming))}
        onPress={() => {
          haptic.tap();
          look.go();
        }}
        style={styles.main}
        testID={`home-next-${step.kind}`}
      >
        <View style={styles.text}>
          <Text variant="overline" color={colors.onHeroMuted}>
            {t('home.sectionTitle')}
          </Text>
          <Text variant="title" color={colors.onHero}>
            {look.title}
          </Text>
          <Text variant="bodySmall" color={colors.onHeroMuted}>
            {look.body}
          </Text>
          <View style={[styles.go, { backgroundColor: colors.onHero }]}>
            <Text variant="label" color={colors.heroActionText}>
              {t(`home.cta.${step.kind}`)}
            </Text>
            <Ionicons name="arrow-forward" size={iconSize.sm} color={colors.heroActionText} />
          </View>
        </View>
        <Art name={look.art} size={ART} float />
      </AnimatedPressable>
      {stats && stats.length > 0 ? (
        <Pressable
          onPress={onStats}
          disabled={!onStats}
          accessibilityRole="button"
          accessibilityLabel={statsLabel}
          style={({ pressed: down }) => [styles.strip, { backgroundColor: colors.heroGlass, borderTopColor: colors.heroGlassBorder, opacity: down ? 0.8 : 1 }]}
          testID="home-stats"
        >
          {stats.map((stat, n) => (
            <View key={stat.label} style={[styles.stat, n > 0 && { borderLeftColor: colors.heroGlassBorder, borderLeftWidth: StyleSheet.hairlineWidth }]}>
              <Text variant="metricSmall" color={colors.onHero} center>
                {stat.value}
              </Text>
              <Text variant="caption" color={colors.onHeroMuted} center numberOfLines={1}>
                {stat.label}
              </Text>
            </View>
          ))}
        </Pressable>
      ) : null}
    </Animated.View>
  );
  // Beside the card, not inside it: a button within a button can't be reached by a screen reader.
  return step.kind === 'followUp' ? (
    <View style={styles.answered}>
      {card}
      <FollowUpButtons key={step.jobId} jobId={step.jobId} />
    </View>
  ) : (
    card
  );
}

/** Answers a due follow-up without opening the job. */
function FollowUpButtons({ jobId }: { jobId: string }) {
  const { t } = useTranslation('sprints');
  const [busy, setBusy] = useState<FollowUpAction | null>(null);
  const [failed, setFailed] = useState(false);

  async function answer(action: FollowUpAction) {
    setBusy(action);
    setFailed(false);
    try {
      await answerFollowUp(jobId, action);
      haptic.success();
      announce(t(action === 'done' ? 'home.followUpCleared' : 'home.followUpMoved'));
    } catch {
      haptic.error();
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button title={t('home.followUpDone')} variant="secondary" loading={busy === 'done'} disabled={busy === 'later'} onPress={() => answer('done')} testID="follow-up-done" />
        </View>
        <View style={styles.action}>
          <Button title={t('home.followUpLater')} variant="secondary" loading={busy === 'later'} disabled={busy === 'done'} onPress={() => answer('later')} testID="follow-up-later" />
        </View>
      </View>
      {failed ? <ErrorBanner message={t('home.followUpFailed')} /> : null}
    </>
  );
}

const ART = 104;
/** The light circles' sizes. */
const ORB_BIG = 200;
const ORB_SMALL = 96;

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden' },
  orb: { position: 'absolute', borderRadius: radius.pill },
  orbBig: { width: ORB_BIG, height: ORB_BIG, top: -ORB_BIG / 2, right: -ORB_BIG / 4 },
  orbSmall: { width: ORB_SMALL, height: ORB_SMALL, bottom: -ORB_SMALL / 3, left: -ORB_SMALL / 3 },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.xl },
  go: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    marginTop: spacing.sm,
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  strip: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.md },
  stat: { flex: 1 },
  answered: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
  text: { flex: 1, gap: spacing.xs },
});
