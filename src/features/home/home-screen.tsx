import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { devTrace } from '@/lib/dev-trace';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Brand } from '@/components/ui/brand';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { JobRow } from '@/features/jobs/components/job-row';
import { NextEvent, nextEventText } from '@/features/jobs/components/next-event';
import { ScoreBadge } from '@/features/resume/components/score-badge';
import { formatEdited } from '@/features/resume/format';
import { withoutEmoji } from '@/lib/without-emoji';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { BadgeList } from '@/features/sprints/components/badge-list';
import { StreakCard } from '@/features/sprints/components/streak-card';
import { DEFAULT_MINUTES, jobMoments, nextStep, openSprintToday, suggestedSkill } from '@/features/sprints/plan';
import { NextStepCard } from './next-step-card';
import { summarize } from './summary';
import { useHomeData } from './use-home-data';

const openJob = (id: string) => router.push({ pathname: '/(app)/jobs/[id]', params: { id } });

/** A section title with an optional link on the right ("See all"). */
function Section({ title, link, onLink, children, index }: { title: string; link?: string; onLink?: () => void; children: ReactNode; index: number }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(motion.stagger * index).duration(motion.base)} style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        {link && onLink ? (
          <Pressable onPress={onLink} accessibilityRole="link" hitSlop={spacing.md} style={styles.link}>
            <Text variant="label" color={colors.primary}>
              {link}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </Animated.View>
  );
}

/** Round icon on the left of a card. */
function Bubble({ icon, onBrand }: { icon: keyof typeof Ionicons.glyphMap; onBrand?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.bubble, { backgroundColor: onBrand ? colors.surface : colors.primarySoft }]}>
      <Ionicons name={icon} size={iconSize.lg} color={colors.primary} />
    </View>
  );
}

function HomeSkeleton() {
  const { t } = useTranslation();
  return (
    <Skeleton label={t('home.loadingA11y')} testID="home-loading">
      <SkeletonBlock height={96} />
      <SkeletonBlock height={72} />
      <SkeletonBlock width="50%" height={spacing.xl} />
      <SkeletonBlock height={88} />
      <SkeletonBlock width="50%" height={spacing.xl} />
      <SkeletonBlock height={80} />
      <SkeletonBlock height={80} />
    </Skeleton>
  );
}

/** Home: the hub every part of the app starts from and comes back to. */
/** A part of Home that hasn't loaded yet: never shown as "none", which would be wrong for this person. */
function NotLoaded({ message, onRetry, testID }: { message: string; onRetry: () => void; testID: string }) {
  const { t } = useTranslation();
  return (
    <Card padding="md" tone="soft" style={styles.row} testID={testID}>
      <Text variant="bodySmall" muted style={styles.cardText}>
        {message}
      </Text>
      <Button title={t('actions.retry')} variant="ghost" onPress={onRetry} />
    </Card>
  );
}

export function HomeScreen() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { t: ti } = useTranslation('interview');
  const { t: ts } = useTranslation('sprints');
  const { jobs, resumes, goal, error, loading, reload, streak, gaps, badges, sprints, dailyMinutes } = useHomeData();
  const summary = useMemo(() => summarize(jobs ?? [], resumes ?? []), [jobs, resumes]);
  const step = useMemo(() => {
    const history = sprints ?? [];
    const open = openSprintToday(history);
    return nextStep({
      ...jobMoments(jobs ?? []),
      resumeCount: resumes ? resumes.length : null,
      jobCount: jobs ? jobs.length : null,
      streak: streak ?? null,
      skill: suggestedSkill(gaps ?? [], badges ?? [], history),
      minutes: open?.minutes ?? dailyMinutes ?? DEFAULT_MINUTES,
      hasOpenSprint: !!open,
    });
  }, [resumes, jobs, streak, gaps, badges, sprints, dailyMinutes]);
  useEffect(() => devTrace(`home shows ${loading ? 'placeholder' : 'content'} (jobs ${jobs ? 'loaded' : 'not yet'}, résumés ${resumes ? 'loaded' : 'not yet'})`), [loading, jobs, resumes]);
  const first = profile?.full_name?.split(' ')[0];
  const greeting = first ? t('home.greeting', { name: first }) : t('home.greetingNoName');
  const { upNext, counts, recent, mainResume, resumeCount } = summary;
  let i = 0;

  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.header}>
          <Brand />
          <IconButton icon="settings-outline" accessibilityLabel={t('home.settings')} onPress={() => router.push('/(app)/settings')} />
        </View>
        <View>
          <Text variant="title" accessibilityRole="header" accessibilityLabel={withoutEmoji(greeting)}>
            {greeting}
          </Text>
          <Text variant="bodySmall" muted>
            {t('home.subtitle')}
          </Text>
        </View>
      </View>

      {loading ? (
        <HomeSkeleton />
      ) : (
        <>
          {error ? <ErrorBanner message={t('home.loadFailed')} onRetry={reload} /> : null}

          {/* The one thing most worth doing now. */}
          <Animated.View entering={FadeInDown.delay(motion.stagger * i++).duration(motion.base)}>
            <NextStepCard step={step} />
          </Animated.View>

          {/* The main action of the app, always one tap away (unless it's the next step already). */}
          {step.kind !== 'scan' ? (
            <Animated.View entering={FadeInDown.delay(motion.stagger * i++).duration(motion.base)}>
              <Card
                padding="md"
                onPress={() => router.push('/(app)/jobs/scan')}
                accessibilityLabel={t('home.scan.title')}
                accessibilityHint={t('home.scan.body')}
                style={styles.row}
                testID="home-scan"
              >
                <Bubble icon="scan-outline" />
                <View style={styles.cardText}>
                  <Text variant="button">{t('home.scan.title')}</Text>
                  <Text variant="bodySmall" muted>
                    {t('home.scan.body')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
              </Card>
            </Animated.View>
          ) : null}

          {streak ? (
            <Section title={ts('hub.title')} link={ts('hub.start')} onLink={() => router.push('/(app)/sprint')} index={i++}>
              <StreakCard streak={streak} compact onPress={() => router.push('/(app)/sprint')} testID="home-streak" />
              {badges && badges.length > 0 ? <BadgeList badges={badges} testID="home-badges" /> : null}
            </Section>
          ) : null}

          {upNext && !((step.kind === 'followUp' || step.kind === 'deadline') && step.jobId === upNext.job.jobId) ? (
            <Section title={t('home.upNext.title')} index={i++}>
              <Card
                padding="md"
                onPress={() => openJob(upNext.job.jobId)}
                accessibilityLabel={[upNext.job.title, upNext.job.company, nextEventText(upNext.event)].filter(Boolean).join(', ')}
                style={styles.row}
                testID="home-up-next"
              >
                <Bubble icon={upNext.event.kind === 'interview' ? 'calendar-outline' : upNext.event.kind === 'deadline' ? 'hourglass-outline' : 'notifications-outline'} />
                <View style={styles.cardText}>
                  <Text variant="button" numberOfLines={2}>
                    {upNext.job.title}
                  </Text>
                  {upNext.job.company ? (
                    <Text variant="bodySmall" muted numberOfLines={1}>
                      {upNext.job.company}
                    </Text>
                  ) : null}
                  <NextEvent event={upNext.event} />
                </View>
                <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
              </Card>
            </Section>
          ) : null}

          <Section title={t('home.goal.label')} index={i++}>
            <Card
              padding="md"
              onPress={() => router.navigate('/(app)/(tabs)/career')}
              accessibilityLabel={goal ? `${t('home.goal.label')}: ${goal}` : t('home.goal.noneTitle')}
              accessibilityHint={goal ? t('home.goal.see') : t('home.goal.noneBody')}
              style={styles.row}
              testID="home-goal"
            >
              <Bubble icon="compass-outline" />
              <View style={styles.cardText}>
                <Text variant="button">{goal ?? t('home.goal.noneTitle')}</Text>
                <Text variant="bodySmall" muted>
                  {goal ? t('home.goal.see') : t('home.goal.noneBody')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
            </Card>
          </Section>

          <Animated.View entering={FadeInDown.delay(motion.stagger * i++).duration(motion.base)}>
            <Card
              padding="md"
              onPress={() => router.navigate('/(app)/(tabs)/interview')}
              accessibilityLabel={ti('home.title')}
              accessibilityHint={ti('home.body')}
              style={styles.row}
              testID="home-interview"
            >
              <Bubble icon="chatbubbles-outline" />
              <View style={styles.cardText}>
                <Text variant="button">{ti('home.title')}</Text>
                <Text variant="bodySmall" muted>
                  {ti('home.body')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
            </Card>
          </Animated.View>

          {counts.jobs > 0 ? (
            <Section title={t('home.stats.title')} index={i++}>
              <Card padding="md" onPress={() => router.navigate('/(app)/(tabs)/jobs')} accessibilityLabel={t('home.stats.a11y', counts)} testID="home-stats">
                <View style={styles.stats}>
                  {(counts.offers > 0 ? (['jobs', 'applied', 'interviews', 'offers'] as const) : (['jobs', 'applied', 'interviews'] as const)).map((k, n) => (
                    <View key={k} style={[styles.stat, n > 0 && { borderLeftColor: colors.border, borderLeftWidth: StyleSheet.hairlineWidth }]}>
                      <Text variant="metricSmall" center>
                        {counts[k]}
                      </Text>
                      <Text variant="caption" muted center>
                        {t(`home.stats.${k}`)}
                      </Text>
                    </View>
                  ))}
                </View>
              </Card>
            </Section>
          ) : null}

          <Section
            title={t('home.resume.title')}
            link={resumeCount > 1 ? t('home.resume.all', { count: resumeCount }) : undefined}
            onLink={() => router.navigate('/(app)/(tabs)/resume')}
            index={i++}
          >
            {resumes === null ? (
              <NotLoaded message={t('home.resume.unknown')} onRetry={reload} testID="home-resume-unknown" />
            ) : mainResume ? (
              <Card
                padding="md"
                onPress={() => router.push({ pathname: '/(app)/resume/[id]', params: { id: mainResume.id } })}
                accessibilityLabel={`${mainResume.title}. ${t(mainResume.is_primary ? 'home.resume.edited' : 'home.resume.editedOther', { edited: formatEdited(mainResume.updated_at) })}`}
                accessibilityHint={t('home.resume.open')}
                style={styles.row}
                testID="home-resume"
              >
                <Bubble icon="document-text-outline" />
                <View style={styles.cardText}>
                  <Text variant="button" numberOfLines={2}>
                    {mainResume.title}
                  </Text>
                  <Text variant="caption" muted numberOfLines={2}>
                    {t(mainResume.is_primary ? 'home.resume.edited' : 'home.resume.editedOther', { edited: formatEdited(mainResume.updated_at) })}
                  </Text>
                </View>
                <ScoreBadge score={mainResume.ats_score} />
              </Card>
            ) : (
              <Card padding="md" style={styles.empty} testID="home-resume-empty">
                <View style={styles.row}>
                  <Bubble icon="document-text-outline" />
                  <View style={styles.cardText}>
                    <Text variant="button">{t('home.resume.emptyTitle')}</Text>
                    <Text variant="bodySmall" muted>
                      {t('home.resume.emptyBody')}
                    </Text>
                  </View>
                </View>
                <Button title={t('home.resume.emptyAction')} variant="secondary" onPress={() => router.push('/(app)/resume/new')} />
              </Card>
            )}
          </Section>

          <Section
            title={t('home.jobs.title')}
            link={counts.jobs > recent.length ? t('home.jobs.seeAll') : undefined}
            onLink={() => router.navigate('/(app)/(tabs)/jobs')}
            index={i++}
          >
            {jobs === null ? (
              <NotLoaded message={t('home.jobs.unknown')} onRetry={reload} testID="home-jobs-unknown" />
            ) : recent.length > 0 ? (
              recent.map((job, n) => <JobRow key={job.jobId} item={job} index={n} onPress={() => openJob(job.jobId)} />)
            ) : (
              <Card padding="md" tone="soft" testID="home-jobs-empty">
                <Text variant="button">{t('home.jobs.emptyTitle')}</Text>
                <Text variant="bodySmall" muted>
                  {t('home.jobs.emptyBody')}
                </Text>
              </Card>
            )}
          </Section>
        </>
      )}
    </Screen>
  );
}

const BUBBLE = 48;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { gap: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  section: { gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  link: { minHeight: minTouch, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  cardText: { flex: 1, gap: spacing.xs },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, gap: spacing.xs, paddingVertical: spacing.xs },
  empty: { gap: spacing.lg },
});
