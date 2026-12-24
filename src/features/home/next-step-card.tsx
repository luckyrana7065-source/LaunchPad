import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { announce } from '@/components/ui/announce';
import { Art } from '@/components/ui/art';
import type { ArtName } from '@/components/ui/art-images';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { nextEventText } from '@/features/jobs/components/next-event';
import type { NextStep } from '@/features/sprints/plan';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { answerFollowUp, type FollowUpAction } from './follow-up';

type Look = { art: ArtName; title: string; body: string; go: () => void };

/** The one thing most worth doing now, as a single tappable card. */
export function NextStepCard({ step }: { step: NextStep }) {
  const { colors } = useTheme();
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
    <Card
      tone="brand"
      onPress={look.go}
      accessibilityLabel={`${t('home.sectionTitle')}: ${look.title}`}
      accessibilityHint={look.body}
      style={styles.row}
      testID={`home-next-${step.kind}`}
    >
      <Art name={look.art} size={ART} float />
      <View style={styles.text}>
        <Text variant="overline" color={colors.primary}>
          {t('home.sectionTitle')}
        </Text>
        <Text variant="heading">{look.title}</Text>
        {/* textMuted isn't AA on the tinted brand card, so it uses text there. */}
        <Text variant="bodySmall">{look.body}</Text>
      </View>
      <Ionicons name="chevron-forward" size={iconSize.md} color={colors.primary} />
    </Card>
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

const ART = 80;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  answered: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
  text: { flex: 1, gap: spacing.xs },
});
