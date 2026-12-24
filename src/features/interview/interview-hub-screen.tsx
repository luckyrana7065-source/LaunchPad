import { Ionicons } from '@expo/vector-icons';
import type { InterviewLength, QuestionCategory } from '@contracts/interview';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Art } from '@/components/ui/art';
import type { ArtName } from '@/components/ui/art-images';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { PictureTiles } from '@/components/ui/picture-tile';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { BannerSlot } from '@/features/banners/banner-slot';
import { loadRoles, loadTargetRoleId } from '@/features/career/api';
import { myJobs } from '@/features/jobs/api';
import { nextEventText } from '@/features/jobs/components/next-event';
import { upcomingEvent } from '@/features/jobs/tracker';
import type { JobListItem } from '@/features/jobs/types';
import { track } from '@/lib/observability';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { listSessions, sessionsLeft, startInterview } from './api';
import { scoreTone } from './components/debrief-view';
import { PracticeCards, StageRow, type PracticeCard } from './components/practice-cards';
import { interviewErrorMessage } from './errors';
import { practiceJobs, roundStages } from './practice';
import { nextFreeAt } from './round';
import type { SessionSummary } from './types';

type HubData = { goal: string | null; jobs: JobListItem[]; sessions: SessionSummary[]; left: number | null };

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const HERO_ART = 88;
const STAGE_ART: Record<QuestionCategory, ArtName> = { hr: 'chat', behavioural: 'briefcase', role: 'puzzle' };

/** The Interview tab: choose what to practise for and how long, start, and see past rounds. */
export function InterviewHubScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation(['interview', 'common']);
  const params = useLocalSearchParams<{ jobId?: string }>();
  const [data, setData] = useState<HubData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // What the person tapped; until then, the job the tab was opened for (from a job's screen), else the goal.
  const [picked, setTarget] = useState<string | null>(null);
  const target: string = picked ?? params.jobId ?? 'goal';
  const [length, setLength] = useState<InterviewLength>(5);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(true);

  const load = useCallback(() => {
    active.current = true;
    Promise.allSettled([
      Promise.all([loadTargetRoleId(), loadRoles()]).then(([id, roles]) => roles.find((r) => r.id === id)?.title ?? null),
      myJobs.load(),
      listSessions(),
      sessionsLeft(),
    ]).then(([goal, jobs, sessions, left]) => {
      if (!active.current) return;
      setLoadFailed(sessions.status === 'rejected');
      setData({
        goal: goal.status === 'fulfilled' ? goal.value : null,
        jobs: jobs.status === 'fulfilled' ? practiceJobs(jobs.value, params.jobId) : [],
        sessions: sessions.status === 'fulfilled' ? sessions.value : [],
        left: left.status === 'fulfilled' ? left.value : null,
      });
    });
  }, [params.jobId]);

  useFocusEffect(
    useCallback(() => {
      // Each visit starts from where the tab was opened for, e.g. "Practise for this job".
      setTarget(null);
      load();
      return () => {
        active.current = false;
      };
    }, [load]),
  );

  const jobs = data?.jobs ?? [];
  const left = data?.left ?? null;
  const out = left === 0;
  const nextFree = useMemo(() => (out && data ? nextFreeAt(data.sessions) : null), [out, data]);

  const start = async () => {
    if (starting || out) return;
    setStarting(true);
    setError(null);
    try {
      const jobId = target === 'goal' ? undefined : target;
      const session = await startInterview({ jobId, length });
      haptic.success();
      track('interview_started', { length, forJob: !!jobId });
      router.push({ pathname: '/(app)/interview/[id]', params: { id: session.id } });
    } catch (e) {
      haptic.error();
      setError(interviewErrorMessage(e, 'start'));
      load();
    } finally {
      setStarting(false);
    }
  };

  if (!data) {
    return (
      <Screen>
        <BannerSlot />
        <Skeleton label={t('common:states.loading')} testID="interview-hub-loading">
          <SkeletonBlock height={120} />
          <SkeletonBlock width="40%" height={spacing.xl} />
          <SkeletonBlock height={64} />
          <SkeletonBlock height={64} />
          <SkeletonBlock height={56} />
        </Skeleton>
      </Screen>
    );
  }

  const goalCard: PracticeCard = {
    id: 'goal',
    title: data.goal ?? t('hub.forGeneral'),
    subtitle: data.goal ? t('hub.yourGoal') : null,
    note: t('hub.forGoalHint'),
    art: 'target',
    testID: 'interview-for-goal',
  };
  const jobCard = (j: JobListItem): PracticeCard => {
    const event = upcomingEvent(j);
    const soon = event?.kind === 'interview';
    return { id: j.jobId, title: j.title, subtitle: j.company, note: soon ? nextEventText(event) : t('hub.forJobHint'), urgent: soon, testID: `interview-for-${j.jobId}` };
  };
  // The job the tab was opened for comes first, even one that's no longer listed.
  const wanted = params.jobId;
  const cards = !wanted
    ? [goalCard, ...jobs.map(jobCard)]
    : jobs[0]?.jobId === wanted
      ? [jobCard(jobs[0]), goalCard, ...jobs.slice(1).map(jobCard)]
      : [{ id: wanted, title: t('job.practise'), note: t('hub.forJobHint'), art: 'briefcase' as const }, goalCard, ...jobs.map(jobCard)];
  const stages = roundStages(length);

  return (
    <Screen>
      <BannerSlot />
      <Animated.View entering={FadeInDown.duration(motion.base)}>
        <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.heroText}>
            <Text variant="heading" color={colors.onHero} accessibilityRole="header">
              {t('hub.heroTitle')}
            </Text>
            <Text variant="bodySmall" color={colors.onHeroMuted}>
              {t('hub.heroBody')}
            </Text>
          </View>
          <View style={[styles.heroArt, { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder }]}>
            <Art name="mic" size={HERO_ART} float />
          </View>
        </LinearGradient>
      </Animated.View>

      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">
          {t('hub.forTitle')}
        </Text>
        <PracticeCards cards={cards} selectedId={target} onSelect={setTarget} label={t('hub.forTitle')} />
      </View>

      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">
          {t('hub.lengthTitle')}
        </Text>
        <PictureTiles
          columns={2}
          label={t('hub.lengthTitle')}
          tiles={([3, 5] as const).map((n) => ({
            id: String(n),
            art: n === 3 ? 'bolt' : 'target',
            label: n === 3 ? t('hub.quick') : t('hub.full'),
            note: n === 3 ? t('hub.quickBody') : t('hub.fullBody'),
            selected: length === n,
            onPress: () => setLength(n),
            testID: `interview-length-${n}`,
          }))}
        />
      </View>

      <View style={styles.section}>
        <ErrorBanner message={error} />
        <Button title={starting ? t('hub.starting') : t('hub.start')} onPress={start} loading={starting} disabled={out} testID="interview-start" />
        {left != null ? (
          <Text variant="caption" muted center testID="interview-left">
            {out ? [t('hub.noneLeft'), nextFree ? t('hub.nextFree', { date: formatDate(nextFree.toISOString()) }) : ''].filter(Boolean).join(' ') : t('hub.left', { count: left })}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">
          {t('hub.insideTitle')}
        </Text>
        <Card padding="md" testID="interview-stages">
          <View>
            {stages.map((s, i) => (
              <StageRow
                key={s.category}
                index={i}
                art={STAGE_ART[s.category]}
                title={t(`category.${s.category}`)}
                body={t(`hub.inside.${s.category}`)}
                count={t('hub.questions', { count: s.count })}
                last={i === stages.length - 1}
              />
            ))}
          </View>
          <View style={styles.private}>
            <Ionicons name="shield-checkmark" size={iconSize.md} color={colors.success} />
            <Text variant="caption" muted style={styles.flex}>
              {t('hub.private')}
            </Text>
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">
          {t('hub.historyTitle')}
        </Text>
        {loadFailed ? <ErrorBanner message={t('hub.loadFailed')} onRetry={load} /> : null}
        {data.sessions.length === 0 && !loadFailed ? (
          <Card tone="soft" padding="md">
            <Text variant="bodySmall" muted>
              {t('hub.historyEmpty')}
            </Text>
          </Card>
        ) : null}
        {data.sessions.map((s, i) => {
          const status = s.status === 'completed' ? (s.overallScore != null ? t('feedback.scoreShort', { score: s.overallScore }) : t('debrief.title')) : t('hub.notFinished');
          return (
            <Animated.View key={s.id} entering={FadeInDown.delay(motion.stagger * Math.min(i, 6)).duration(motion.base)}>
              <Card
                padding="md"
                onPress={() => router.push({ pathname: '/(app)/interview/[id]', params: { id: s.id } })}
                accessibilityLabel={t('hub.roundA11y', { role: s.company ? `${s.roleTitle}, ${s.company}` : s.roleTitle, date: formatDate(s.createdAt), status })}
                style={styles.round}
                testID={`interview-round-${s.id}`}
              >
                <View style={styles.flex}>
                  <Text variant="button" numberOfLines={1}>
                    {s.company ? `${s.roleTitle} · ${s.company}` : s.roleTitle}
                  </Text>
                  <Text variant="caption" muted>
                    {formatDate(s.createdAt)}
                  </Text>
                </View>
                {s.status === 'completed' && s.overallScore != null ? (
                  <Chip label={status} tone={scoreTone(s.overallScore)} />
                ) : (
                  <Chip label={s.status === 'completed' ? status : t('hub.continue')} tone="neutral" />
                )}
                <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
              </Card>
            </Animated.View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radius.xl, padding: spacing.xl },
  heroText: { flex: 1, gap: spacing.sm },
  heroArt: { borderRadius: radius.pill, borderWidth: 1, padding: spacing.md },
  section: { gap: spacing.md },
  private: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  round: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
