import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { BannerSlot } from '@/features/banners/banner-slot';
import { devTrace } from '@/lib/dev-trace';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/auth-provider';
import { Art } from '@/components/ui/art';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { JobRow } from '@/features/jobs/components/job-row';
import { NextEvent, nextEventText } from '@/features/jobs/components/next-event';
import { ScoreBadge } from '@/features/resume/components/score-badge';
import { formatEdited } from '@/features/resume/format';
import { withoutEmoji } from '@/lib/without-emoji';
import type { ArtName } from '@/components/ui/art-images';
import { initials } from '@/components/ui/company-mark';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { BadgeList } from '@/features/sprints/components/badge-list';
import { StreakCard } from '@/features/sprints/components/streak-card';
import { DEFAULT_MINUTES, jobMoments, nextStep, openSprintToday, suggestedSkill } from '@/features/sprints/plan';
import { NextStepCard, type HeroStat } from './next-step-card';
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

/** One of Home's four shortcuts: a 3D picture on a soft tile, and a short name. */
function QuickAction({ art, label, hint, onPress, testID }: { art: ArtName; label: string; hint: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Card tone="raised" padding="md" onPress={onPress} accessibilityLabel={label} accessibilityHint={hint} style={styles.quick} testID={testID}>
      <View style={[styles.quickArt, { backgroundColor: colors.primarySoft }]}>
        <Art name={art} size={QUICK_ART} />
      </View>
      <Text variant="label" center numberOfLines={2}>
        {label}
      </Text>
    </Card>
  );
}

/** The person's initials in a circle: their account, and the way to Settings. */
function Avatar({ name, label, onPress }: { name: string | undefined; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const letters = initials(name ?? '');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.avatar, { backgroundColor: colors.primarySoft, borderColor: colors.surface, opacity: pressed ? 0.8 : 1 }]}
      testID="home-settings"
    >
      {letters ? (
        <Text variant="label" color={colors.primary}>
          {letters}
        </Text>
      ) : (
        <Ionicons name="person" size={iconSize.md} color={colors.primary} />
      )}
    </Pressable>
  );
}

function HomeSkeleton() {
  const { t } = useTranslation();
  return (
    <Skeleton label={t('home.loadingA11y')} testID="home-loading">
      <SkeletonBlock height={200} />
      <SkeletonBlock height={104} />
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
  const { jobs, resumes, goal, main, loading, streak, gaps, badges, sprints, dailyMinutes } = useHomeData();
  const reload = () => main.forEach((list) => void list.reload());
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
  const { fontScale } = useWindowDimensions();
  // Four across normally; two by two once large text would squeeze the names.
  const quickRows = fontScale > 1.3 ? 2 : 1;
  const heroStats: HeroStat[] =
    counts.jobs > 0 || (streak?.current ?? 0) > 0
      ? [
          { value: streak?.current ?? 0, label: t('home.stats.streak') },
          { value: counts.applied, label: t('home.stats.applied') },
          { value: counts.interviews, label: t('home.stats.interviews') },
        ]
      : [];
  const quick = [
    { art: 'phone', label: t('home.quick.scan'), hint: t('home.scan.body'), onPress: () => router.push('/(app)/jobs/scan'), testID: 'home-scan' },
    { art: 'document', label: t('home.quick.resumes'), hint: t('home.quick.resumesHint'), onPress: () => router.navigate('/(app)/(tabs)/resume'), testID: 'home-resumes' },
    { art: 'mic', label: t('home.quick.interview'), hint: ti('home.body'), onPress: () => router.navigate('/(app)/(tabs)/interview'), testID: 'home-interview' },
    { art: 'bolt', label: t('home.quick.sprint'), hint: t('home.quick.sprintHint'), onPress: () => router.push('/(app)/sprint'), testID: 'home-sprint' },
  ] as const;
  let i = 0;

  return (
    <Screen>
      <BannerSlot />
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header" accessibilityLabel={withoutEmoji(greeting)}>
            {greeting}
          </Text>
          <Text variant="bodySmall" muted>
            {t('home.subtitle')}
          </Text>
        </View>
        <Avatar name={profile?.full_name ?? undefined} label={t('home.settings')} onPress={() => router.push('/(app)/settings')} />
      </View>

      {loading ? (
        <HomeSkeleton />
      ) : (
        <>
          <RefreshFailed lists={main} />

          {/* The one thing most worth doing now. */}
          <Animated.View entering={FadeInDown.delay(motion.stagger * i++).duration(motion.base)}>
            <NextStepCard
              step={step}
              stats={heroStats}
              onStats={() => router.navigate('/(app)/(tabs)/jobs')}
              statsLabel={t('home.stats.a11y', counts)}
            />
          </Animated.View>

          <Section title={t('home.quick.title')} index={i++}>
            <View style={styles.quickGrid}>
              {quick.map((q) => (
                <View key={q.testID} style={quickRows === 2 ? styles.quickHalf : styles.quickQuarter}>
                  <QuickAction art={q.art} label={q.label} hint={q.hint} onPress={q.onPress} testID={q.testID} />
                </View>
              ))}
            </View>
          </Section>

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
                <Art name={upNext.event.kind === 'interview' ? 'calendar' : upNext.event.kind === 'deadline' ? 'clock' : 'bell'} size={ROW_ART} />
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
            {goal === null ? (
              <NotLoaded message={t('home.goal.unknown')} onRetry={reload} testID="home-goal-unknown" />
            ) : (
              <Card
                padding="md"
                onPress={() => router.navigate('/(app)/(tabs)/career')}
                accessibilityLabel={goal.title ? `${t('home.goal.label')}: ${goal.title}` : t('home.goal.noneTitle')}
                accessibilityHint={goal.title ? t('home.goal.see') : t('home.goal.noneBody')}
                style={styles.row}
                testID="home-goal"
              >
                <Art name="compass" size={ROW_ART} />
                <View style={styles.cardText}>
                  <Text variant="button">{goal.title ?? t('home.goal.noneTitle')}</Text>
                  <Text variant="bodySmall" muted>
                    {goal.title ? t('home.goal.see') : t('home.goal.noneBody')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
              </Card>
            )}
          </Section>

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
                <Art name="document" size={ROW_ART} />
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
                  <Art name="document" size={ROW_ART} />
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

/** The picture on the left of a card. */
const ROW_ART = 48;
/** The picture on a quick action, and its tile. */
const QUICK_ART = 40;
const QUICK_TILE = 52;
const AVATAR = 44;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  section: { gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  link: { minHeight: minTouch, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  cardText: { flex: 1, gap: spacing.xs },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs, rowGap: spacing.sm },
  quickQuarter: { width: '25%', paddingHorizontal: spacing.xs },
  quickHalf: { width: '50%', paddingHorizontal: spacing.xs },
  quick: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs, flexGrow: 1 },
  quickArt: { width: QUICK_TILE, height: QUICK_TILE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  empty: { gap: spacing.lg },
});
