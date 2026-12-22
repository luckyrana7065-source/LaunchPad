import { Ionicons } from '@expo/vector-icons';
import type { InterviewLength } from '@contracts/interview';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { loadRoles, loadTargetRoleId } from '@/features/career/api';
import { listMyJobs } from '@/features/jobs/api';
import { CLOSED_STAGES } from '@/features/jobs/tracker';
import type { JobListItem } from '@/features/jobs/types';
import { track } from '@/lib/observability';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { listSessions, sessionsLeft, startInterview } from './api';
import { scoreTone } from './components/debrief-view';
import { interviewErrorMessage } from './errors';
import { nextFreeAt } from './round';
import type { SessionSummary } from './types';

const MAX_JOBS = 4;

type HubData = { goal: string | null; jobs: JobListItem[]; sessions: SessionSummary[]; left: number | null };

/** Open applications worth practising for: interviews first, then the newest. */
export function practiceJobs(jobs: JobListItem[]): JobListItem[] {
  const rank = (j: JobListItem) => (j.trackerStatus === 'interview' ? 0 : j.trackerStatus === 'assessment' ? 1 : 2);
  return jobs
    .filter((j) => !CLOSED_STAGES.includes(j.trackerStatus) && j.trackerStatus !== 'offer')
    .sort((a, b) => rank(a) - rank(b) || (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0))
    .slice(0, MAX_JOBS);
}

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** One choice in a radio list: a target to practise for. */
function Option({ title, body, selected, onPress, testID }: { title: string; body?: string; selected: boolean; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[styles.option, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}
      testID={testID}
    >
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={iconSize.md} color={selected ? colors.primary : colors.textMuted} />
      <View style={styles.flex}>
        <Text variant="button" numberOfLines={2}>
          {title}
        </Text>
        {body ? (
          <Text variant="caption" color={selected ? colors.text : colors.textMuted} numberOfLines={2}>
            {body}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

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
      listMyJobs(),
      listSessions(),
      sessionsLeft(),
    ]).then(([goal, jobs, sessions, left]) => {
      if (!active.current) return;
      setLoadFailed(sessions.status === 'rejected');
      setData({
        goal: goal.status === 'fulfilled' ? goal.value : null,
        jobs: jobs.status === 'fulfilled' ? practiceJobs(jobs.value) : [],
        sessions: sessions.status === 'fulfilled' ? sessions.value : [],
        left: left.status === 'fulfilled' ? left.value : null,
      });
    });
  }, []);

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

  // A job opened from its detail screen (or a job that's no longer listed) is still offered.
  const jobs = data?.jobs ?? [];
  const chosenJob = target === 'goal' ? null : jobs.find((j) => j.jobId === target);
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

  const goalLabel = data.goal ? t('hub.forGoal', { role: data.goal }) : t('hub.forGeneral');

  return (
    <Screen>
      <Animated.View entering={FadeInDown.duration(motion.base)}>
        <Card tone="brand" style={styles.hero}>
          <View style={[styles.heroIcon, { backgroundColor: colors.surface }]}>
            <Ionicons name="chatbubbles-outline" size={iconSize.lg} color={colors.primary} />
          </View>
          <Text variant="heading" accessibilityRole="header">
            {t('hub.heroTitle')}
          </Text>
          <Text variant="bodySmall">{t('hub.heroBody')}</Text>
        </Card>
      </Animated.View>

      <View style={styles.section} accessibilityRole="radiogroup">
        <Text variant="heading" accessibilityRole="header">
          {t('hub.forTitle')}
        </Text>
        <Option title={goalLabel} body={t('hub.forGoalHint')} selected={target === 'goal'} onPress={() => setTarget('goal')} testID="interview-for-goal" />
        {jobs.map((j) => (
          <Option
            key={j.jobId}
            title={j.company ? `${j.title} · ${j.company}` : j.title}
            body={t('hub.forJobHint')}
            selected={target === j.jobId}
            onPress={() => setTarget(j.jobId)}
            testID={`interview-for-${j.jobId}`}
          />
        ))}
        {target !== 'goal' && !chosenJob ? <Option title={t('job.practise')} selected onPress={() => {}} /> : null}
      </View>

      <View style={styles.section} accessibilityRole="radiogroup">
        <Text variant="heading" accessibilityRole="header">
          {t('hub.lengthTitle')}
        </Text>
        <View style={styles.lengths}>
          {([3, 5] as const).map((n) => (
            <View key={n} style={styles.flex}>
              <Option title={n === 3 ? t('hub.quick') : t('hub.full')} body={n === 3 ? t('hub.quickBody') : t('hub.fullBody')} selected={length === n} onPress={() => setLength(n)} testID={`interview-length-${n}`} />
            </View>
          ))}
        </View>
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
  hero: { gap: spacing.sm },
  heroIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  section: { gap: spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, minHeight: minTouch },
  lengths: { flexDirection: 'row', gap: spacing.md },
  round: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
