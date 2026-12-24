import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { RichText } from '@/components/ui/rich-text';
import { Text } from '@/components/ui/text';
import { myGoal } from '@/features/career/api';
import { getMyJob } from '@/features/jobs/api';
import { useResource } from '@/lib/store/use-resource';
import { iconSize, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { myBadges, mySkillGaps, mySprints } from '../api';
import { DEFAULT_MINUTES, levelFor, skillForJob } from '../plan';

/**
 * After a practice interview: a sprint for a skill the job asks for and the person lacks, or, for a
 * round about their career goal (or a job with no such gap), their top skill gap. Nothing when there's none.
 */
export function InterviewSprintCard({ jobId }: { jobId: string | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('sprints');
  const gaps = useResource(mySkillGaps);
  const badges = useResource(myBadges);
  const history = useResource(mySprints);
  const goal = useResource(myGoal);
  // The job's missing skills, by name (null until loaded; [] when it has none or can't be read).
  const [missing, setMissing] = useState<{ jobId: string; skills: string[] } | null>(null);

  useEffect(() => {
    if (!jobId) return;
    let live = true;
    getMyJob(jobId)
      .then((d) => live && setMissing({ jobId, skills: [...(d?.fit?.missingRequiredSkills ?? []), ...(d?.fit?.missingPreferredSkills ?? [])] }))
      .catch(() => live && setMissing({ jobId, skills: [] }));
    return () => {
      live = false;
    };
  }, [jobId]);

  const pick = useMemo(() => {
    const earned = new Set((badges.data ?? []).map((b) => b.skillId));
    const open = (gaps.data ?? []).filter((g) => !earned.has(g.skillId));
    const forJob = jobId && missing?.jobId === jobId ? skillForJob(open, missing.skills) : null;
    if (forJob) return { gap: forJob, forJob: true };
    // For a job, wait for its skills before falling back, so the card doesn't change under the person.
    if (jobId && missing?.jobId !== jobId) return null;
    return open[0] ? { gap: open[0], forJob: false } : null;
  }, [badges.data, gaps.data, jobId, missing]);

  if (!pick) return null;
  const { gap, forJob } = pick;
  const level = t(`level.${levelFor(gap.skillId, history.data ?? [])}` as 'level.0');
  const minutes = goal.data?.dailyMinutes ?? DEFAULT_MINUTES;
  const title = forJob ? t('interview.jobTitle') : t('interview.goalTitle');
  const body = forJob ? t('interview.jobBody', { skill: gap.name }) : t('interview.goalBody', { skill: gap.name });
  return (
    <Card style={styles.card} testID="interview-sprint">
      <View style={styles.head}>
        <View style={[styles.bubble, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="flash-outline" size={iconSize.md} color={colors.primary} />
        </View>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
      </View>
      <RichText inline>{body}</RichText>
      <View style={styles.chips} accessible accessibilityLabel={`${gap.name}. ${t('interview.meta', { minutes, level })}`}>
        <Chip label={gap.name} tone="brand" />
        <Chip label={t('interview.meta', { minutes, level })} />
      </View>
      <Button
        title={t('interview.action', { skill: gap.name })}
        variant="secondary"
        onPress={() => router.push({ pathname: '/(app)/sprint', params: { skillId: gap.skillId } })}
        testID="interview-sprint-start"
      />
    </Card>
  );
}

const BUBBLE = 36;

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
});
