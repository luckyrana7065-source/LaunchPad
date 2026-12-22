import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import type { NextStep } from '@/features/sprints/plan';
import { iconSize, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Look = { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; go: () => void };

/** The one thing most worth doing now, as a single tappable card. */
export function NextStepCard({ step }: { step: NextStep }) {
  const { colors } = useTheme();
  const { t } = useTranslation('sprints');
  const look = ((): Look => {
    switch (step.kind) {
      case 'resume':
        return { icon: 'document-text-outline', title: t('home.resumeTitle'), body: t('home.resumeBody'), go: () => router.push('/(app)/resume/new') };
      case 'interview':
        return {
          icon: 'chatbubbles-outline',
          title: t('home.interviewTitle'),
          body: step.company ? t('home.interviewBody', { role: step.title, company: step.company }) : t('home.interviewBodyNoCompany', { role: step.title }),
          go: () => router.navigate({ pathname: '/(app)/(tabs)/interview', params: { jobId: step.jobId } }),
        };
      case 'followUp':
        return {
          icon: 'notifications-outline',
          title: t('home.followUpTitle'),
          body: step.company ? `${step.title} · ${step.company}` : step.title,
          go: () => router.push({ pathname: '/(app)/jobs/[id]', params: { id: step.jobId } }),
        };
      case 'sprint': {
        const skill = step.skill;
        return {
          icon: 'flash-outline',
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
        return { icon: 'scan-outline', title: t('home.scanTitle'), body: t('home.scanBody'), go: () => router.push('/(app)/jobs/scan') };
      case 'done':
        return { icon: 'checkmark-circle-outline', title: t('home.doneTitle'), body: t('home.doneBody'), go: () => router.push('/(app)/sprint') };
    }
  })();
  return (
    <Card
      tone="brand"
      onPress={look.go}
      accessibilityLabel={`${t('home.sectionTitle')}: ${look.title}`}
      accessibilityHint={look.body}
      style={styles.row}
      testID={`home-next-${step.kind}`}
    >
      <View style={[styles.bubble, { backgroundColor: colors.surface }]}>
        <Ionicons name={look.icon} size={iconSize.lg} color={colors.primary} />
      </View>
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
}

const BUBBLE = 48;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1, gap: spacing.xs },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
