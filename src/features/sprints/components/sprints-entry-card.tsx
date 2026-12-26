import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useResource } from '@/lib/store/use-resource';
import { iconSize, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useMemo } from 'react';
import { myBadges, mySprints, myStreak } from '../api';
import { skillStages } from '../plan';
import { SkillProgressList } from './skill-progress-list';
import { streakText } from './streak-card';

/** The most recent skills shown on the Career tab; the hub lists them all. */
const CAREER_SKILLS = 4;

/** Skill sprints from the Career tab: the streak in a line, how far each skill has got, and a way in. */
export function SprintsEntryCard() {
  const { colors } = useTheme();
  const { t } = useTranslation('sprints');
  const streak = useResource(myStreak);
  const badges = useResource(myBadges);
  const history = useResource(mySprints);
  const stages = useMemo(() => (badges.data && history.data ? skillStages(badges.data, history.data) : null), [badges.data, history.data]);
  const line = streak.data ? streakText(streak.data, t as never) : null;
  return (
    <View style={styles.wrap}>
      <Card
        padding="md"
        onPress={() => router.push('/(app)/sprint')}
        accessibilityLabel={[t('hub.title'), line?.title, line?.status].filter(Boolean).join('. ')}
        style={styles.row}
        testID="career-sprints"
      >
        <View style={[styles.bubble, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="flash-outline" size={iconSize.lg} color={colors.primary} />
        </View>
        <View style={styles.text}>
          <Text variant="button">{t('hub.title')}</Text>
          <Text variant="bodySmall" muted>
            {line ? `${line.title} · ${line.status}` : t('hub.intro')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
      </Card>
      <Text variant="heading" accessibilityRole="header">
        {t('progress.title')}
      </Text>
      {stages ? <SkillProgressList items={stages} limit={CAREER_SKILLS} testID="career-skills" /> : null}
    </View>
  );
}

const BUBBLE = 48;

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1, gap: spacing.xs },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
