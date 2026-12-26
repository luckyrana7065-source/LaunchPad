import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { announce } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { jobExampleText } from '@/features/ai-feedback/examples';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { FitRing } from '@/features/career/components/fit-ring';
import { ConfirmSheet } from '@/features/resume/components/confirm-sheet';
import { toFriendlyError } from '@/lib/errors';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { forgetJobDetail, getMyJob, myJobs, peekJobDetail, peekScanMeta, removeMyJob, rescoreJob, setTrackerStatus } from './api';
import { JobDescription } from './components/job-description';
import { JobFitBreakdown } from './components/job-fit-breakdown';
import { JobHeader, titleOf } from './components/job-header';
import { KnockoutList } from './components/knockout-list';
import { SectionCard } from './components/section-card';
import { SkillChipGroup } from './components/skill-chip-group';
import { SkillGapCard } from './components/skill-gap-card';
import { fitColor } from './components/tones';
import { TrackerPicker } from './components/tracker-picker';
import { friendlyJobError, JobError, readFunctionError } from './errors';
import { closeMatches, onlyListedSkills, verifiedSkills } from './fit-copy';
import { fitVerdict } from './format';
import { ApplicationCard } from './components/application-card';
import { toReminderJob } from './reminder-plan';
import { clearJobReminders, syncJobReminders } from './reminders';
import { onSkillVerified, prepareSkillChecks } from './skill-check';
import { gapSkills, learnUrl } from './skill-gap';
import type { JobListItem, TrackerStatus, UserJobDetail } from './types';
import { scoreBand, track } from '@/lib/observability';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

function messageFor(err: unknown): string {
  return err instanceof JobError ? friendlyJobError(err.code).message : toFriendlyError(err).message;
}

/** Placeholder shaped like the job: logo, title and company (real when the list has them), fact chips, then the fit card. */
function DetailSkeleton({ listed }: { listed?: JobListItem }) {
  const { t } = useTranslation('jobs');
  const rest = (
    <Skeleton label={t('detail.loadingA11y')}>
      {listed ? null : (
        <>
          <SkeletonBlock width={48} height={48} />
          <SkeletonBlock width="80%" height={28} />
          <SkeletonBlock width="55%" height={16} />
        </>
      )}
      <View style={styles.skelChips}>
        <SkeletonBlock width={88} height={32} round />
        <SkeletonBlock width={112} height={32} round />
        <SkeletonBlock width={72} height={32} round />
      </View>
      <Card>
        <View style={styles.fitTop}>
          <SkeletonBlock width={168} height={168} round />
          <SkeletonBlock width="50%" height={20} />
          <SkeletonText lines={2} />
        </View>
      </Card>
    </Skeleton>
  );
  return listed ? (
    <>
      <JobHeader job={titleOf(listed)} />
      {rest}
    </>
  ) : (
    rest
  );
}

/** One matched job: header, Job Fit ring and breakdown, skills, description and actions. */
export function JobDetailScreen() {
  const { t: ti } = useTranslation('interview');
  const params = useLocalSearchParams<{ id: string; fresh?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const fresh = params.fresh === '1';
  const scanMeta = fresh ? peekScanMeta(params.id) : undefined;
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');

  const [detail, setDetail] = useState<UserJobDetail | null>(() => peekJobDetail(id));
  // Its row in the list the person tapped: the top of the page is there at once.
  const [listed] = useState(() => (peekJobDetail(id) ? undefined : myJobs.snapshot().data?.find((j) => j.jobId === id)));
  const [load, setLoad] = useState<LoadState>(() => (peekJobDetail(id) ? 'ready' : 'loading'));
  const [error, setError] = useState<string | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [askApplied, setAskApplied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [partialFailed, setPartialFailed] = useState(false);

  // A status on its way to the server: a load that answers meanwhile still has the old one.
  const pendingStatus = useRef<TrackerStatus | null>(null);

  useEffect(() => {
    let active = true;
    // With the scan result already on screen, a failed background refresh stays silent.
    const cached = peekJobDetail(id);
    getMyJob(id)
      .then((d) => {
        if (!active) return;
        if (d) {
          setDetail(pendingStatus.current ? { ...d, trackerStatus: pendingStatus.current } : d);
          setLoad('ready');
        } else {
          // Not in this person's jobs (removed, or another account's cached copy): never show it.
          forgetJobDetail(id);
          setDetail(null);
          setLoad('missing');
        }
      })
      .catch((err) => {
        if (!active) return;
        // Only the scan result is here: the person's own status and notes are still missing.
        if (cached?.partial) setPartialFailed(true);
        if (cached) return;
        setLoad('error');
        setError(messageFor(err));
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  function retryLoad() {
    setError(null);
    setPartialFailed(false);
    if (!detail) setLoad('loading');
    setAttempt((n) => n + 1);
  }

  async function recheck() {
    if (!detail) return;
    setRescoring(true);
    setError(null);
    try {
      const before = detail.fit?.score ?? null;
      const wasLocked = !detail.fitUnlocked;
      const { fit } = await rescoreJob(id);
      // A first check with nothing to score against uses nothing and leaves the job locked.
      if (wasLocked && !fit) {
        setError(t('open.noProfileBody'));
        return;
      }
      setDetail((d) => (d ? { ...d, fit, fitUnlocked: true } : d));
      setDelta(before != null && fit ? fit.score - before : null);
      haptic.success();
      track('job_rechecked', { fit: scoreBand(fit?.score) });
      if (fit) announce(t('detail.recheckDone', { score: fit.score }));
    } catch (err) {
      haptic.error();
      setError(friendlyJobError(await readFunctionError(err)).message);
    } finally {
      setRescoring(false);
    }
  }

  async function changeStatus(status: TrackerStatus) {
    if (!detail) return;
    const previous = detail.trackerStatus;
    pendingStatus.current = status;
    setDetail({ ...detail, trackerStatus: status });
    setAskApplied(false);
    setSavingStatus(true);
    setError(null);
    try {
      const { appliedAt, appliedResume } = await setTrackerStatus(id, status, { appliedAt: detail.appliedAt, hasAppliedResume: !!detail.appliedResume });
      setDetail((d) => (d ? { ...d, trackerStatus: status, appliedAt, appliedResume: appliedResume ?? d.appliedResume } : d));
      if (status === 'offer') haptic.success();
      track('job_status_changed', { status, via: 'detail' });
      // Closing an application cancels its reminders; reopening brings them back.
      syncJobReminders(toReminderJob({ ...detail, trackerStatus: status }), { ask: false });
    } catch (err) {
      // Only the status goes back: anything else that changed meanwhile is right.
      setDetail((d) => (d ? { ...d, trackerStatus: previous } : d));
      haptic.error();
      setError(messageFor(err));
    } finally {
      pendingStatus.current = null;
      setSavingStatus(false);
    }
  }

  async function apply() {
    const url = detail?.job.apply_url;
    if (!url) return;
    try {
      await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
      if (detail?.trackerStatus === 'saved' && !detail.partial) setAskApplied(true);
    } catch {
      setError(t('errors.openApplyFailed'));
    }
  }

  /** "I have this" opens a short test; a pass adds the skill and the fit is checked again. */
  function haveSkill(name: string) {
    router.push({ pathname: '/(app)/skill-check', params: { skill: name } });
  }
  // A skill just verified: re-check free, but only a fit already unlocked (never spend a check unasked).
  const recheckRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    recheckRef.current = detail?.fitUnlocked ? recheck : null;
  });
  useEffect(() => onSkillVerified(() => void recheckRef.current?.()), []);
  // Write the tests for the missing skills (must-haves first) while the person reads the job.
  const gapNames = gapSkills(detail?.fit ?? null)
    .map((s) => s.name)
    .join('\n');
  useEffect(() => {
    if (gapNames) prepareSkillChecks(gapNames.split('\n'));
  }, [gapNames]);

  function learnSkill(name: string) {
    WebBrowser.openBrowserAsync(learnUrl(name), { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET }).catch(() =>
      setError(t('errors.openLearnFailed')),
    );
  }

  function tailor() {
    router.push({ pathname: '/(app)/resume/tailor', params: { jobId: id } });
  }

  if (load === 'loading' || (!detail && load !== 'missing' && load !== 'error')) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <Screen>
          <DetailSkeleton listed={listed} />
        </Screen>
      </>
    );
  }

  if (!detail) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <Screen footer={<Button title={t('detail.goToJobs')} onPress={() => router.replace('/(app)/(tabs)/jobs')} />}>
          {load === 'error' ? (
            <ErrorState title={t('detail.loadFailed')} message={error ?? t('detail.tryAgain')} onRetry={retryLoad} />
          ) : (
            <EmptyState
              art="magnifier"
              title={t('detail.missingTitle')}
              body={t('detail.missingBody')}
            />
          )}
        </Screen>
      </>
    );
  }

  const { job, fit } = detail;
  const verdict = fit ? fitVerdict(fit.score) : null;
  const gap = gapSkills(fit);

  async function remove() {
    if (!detail) return;
    setRemoving(true);
    try {
      await removeMyJob(id);
      await clearJobReminders(id);
      haptic.success();
      track('job_removed', { status: detail.trackerStatus });
      announce(t('detail.removed'));
      setConfirmRemove(false);
      // Lists reload when shown, so the job is gone from wherever the person came from.
      if (router.canGoBack()) router.back();
      else router.replace('/(app)/(tabs)/jobs');
    } catch (e) {
      haptic.error();
      setConfirmRemove(false);
      setError(toFriendlyError(e).message);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Screen
        footer={
          job.apply_url ? (
            <Button title={t('detail.apply')} onPress={apply} icon={<Ionicons name="open-outline" size={iconSize.md} color={colors.primaryText} />} testID="job-apply" />
          ) : null
        }
      >
        {fresh ? (
          <Animated.View
            entering={FadeInDown.duration(motion.slow)}
            style={[styles.savedNote, { backgroundColor: colors.primarySoft }]}
            accessibilityLiveRegion="polite"
          >
            <Ionicons name="bookmark" size={iconSize.sm} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              {t('detail.savedNote')}
            </Text>
          </Animated.View>
        ) : null}

        <JobHeader job={job} still={!!listed} />
        {fresh ? (
          <FeedbackBar
            target={scanMeta ? { meta: scanMeta, feature: 'job_screenshot' } : undefined}
            question="job"
            example={() => ({ input: '', output: jobExampleText(job) })}
            testID="job-feedback"
          />
        ) : null}
        <ErrorBanner message={error} />

        {fit ? (
          <SectionCard index={1}>
            <View style={styles.fitTop} accessible accessibilityLabel={t('detail.fitA11y', { score: fit.score, title: verdict?.title ?? '', body: verdict?.body ?? '' })}>
              <FitRing key={fit.score} score={fit.score} size={168} thickness={13} delay={200} />
              <Animated.View entering={FadeIn.delay(motion.countUp).duration(motion.base)} style={styles.verdict}>
                <Text variant="heading" center color={fitColor(fit.score, colors)}>
                  {verdict?.title}
                </Text>
                <Text muted center>
                  {verdict?.body}
                </Text>
                {delta != null ? (
                  <Animated.View key={`${fit.score}`} entering={FadeIn.duration(motion.slow).easing(easeOut)} style={[styles.delta, { backgroundColor: delta > 0 ? colors.successSoft : colors.surfaceAlt }]}>
                    <Text variant="label" color={delta > 0 ? colors.success : colors.text}>
                      {delta === 0 ? t('detail.deltaNone') : t('detail.delta', { delta: delta > 0 ? `+${delta}` : `${delta}` })}
                    </Text>
                  </Animated.View>
                ) : null}
              </Animated.View>
            </View>
            <KnockoutList knockouts={fit.knockouts} />
            <Button title={t('detail.recheck')} variant="secondary" onPress={recheck} loading={rescoring} icon={<Ionicons name="refresh" size={iconSize.sm} color={colors.text} />} />
          </SectionCard>
        ) : !detail.fitUnlocked ? (
          <SectionCard index={1} title={t('detail.noFitTitle')} subtitle={t('detail.lockedFitSubtitle')}>
            <Button
              title={t('open.checkFit')}
              onPress={recheck}
              loading={rescoring}
              accessibilityHint={t('open.checkFitHint')}
              icon={<Ionicons name="speedometer-outline" size={iconSize.md} color={colors.primaryText} />}
              testID="job-check-fit"
            />
          </SectionCard>
        ) : (
          <SectionCard index={1} title={t('detail.noFitTitle')} subtitle={t('detail.noFitSubtitle')}>
            <Button title={t('detail.buildResume')} onPress={() => router.push('/(app)/resume/new')} />
            <Button title={t('detail.recheck')} variant="ghost" onPress={recheck} loading={rescoring} />
          </SectionCard>
        )}

        {askApplied ? (
          <Animated.View
            entering={FadeInDown.duration(motion.slow).easing(easeOut)}
            style={[styles.ask, { backgroundColor: colors.surface, borderColor: colors.primary }]}
            accessibilityLiveRegion="polite"
          >
            <Text variant="label" accessibilityRole="header">
              {t('detail.askApplied')}
            </Text>
            <View style={styles.askRow}>
              <View style={styles.flex}>
                <Button title={t('detail.markApplied')} onPress={() => changeStatus('applied')} />
              </View>
              <View style={styles.flex}>
                <Button title={t('detail.notYet')} variant="ghost" onPress={() => setAskApplied(false)} />
              </View>
            </View>
          </Animated.View>
        ) : null}

        {detail.partial ? (
          <SectionCard index={2} title={t('application.title')}>
            {partialFailed ? (
              <ErrorBanner message={t('application.loadFailed')} onRetry={retryLoad} />
            ) : (
              <Skeleton label={t('application.loadingA11y')}>
                <SkeletonBlock height={spacing.xxxl} />
                <SkeletonText lines={3} />
              </Skeleton>
            )}
          </SectionCard>
        ) : (
          <>
            <SectionCard index={2} title={t('detail.statusTitle')}>
              <TrackerPicker value={detail.trackerStatus} onChange={changeStatus} disabled={savingStatus} />
            </SectionCard>

            <SectionCard index={2} title={t('application.title')}>
              <ApplicationCard key={detail.job.id} detail={detail} onChange={setDetail} onError={setError} />
            </SectionCard>
          </>
        )}

        {/* Practice fits any open application, most of all one with an interview coming up. */}
        {detail.trackerStatus !== 'rejected' && detail.trackerStatus !== 'withdrawn' ? (
          <Button
            title={ti('job.practise')}
            variant={detail.trackerStatus === 'interview' ? 'primary' : 'secondary'}
            icon={<Ionicons name="chatbubbles-outline" size={iconSize.md} color={detail.trackerStatus === 'interview' ? colors.primaryText : colors.primary} />}
            onPress={() => router.dismissTo({ pathname: '/(app)/(tabs)/interview', params: { jobId: detail.job.id } })}
            testID="job-practise-interview"
          />
        ) : null}

        {fit ? (
          <SectionCard index={3} title={t('detail.whyTitle')} subtitle={t('detail.whySubtitle')}>
            <JobFitBreakdown fit={fit} job={job} />
          </SectionCard>
        ) : null}

        {fit && (fit.matchedSkills.length > 0 || fit.missingRequiredSkills.length > 0 || fit.missingPreferredSkills.length > 0) ? (
          <SectionCard index={4} title={t('detail.skillsTitle')}>
            <SkillChipGroup title={t('detail.youHave')} names={fit.matchedSkills} tone="match" />
            <SkillChipGroup title={t('detail.verified')} hint={t('detail.verifiedHint')} names={verifiedSkills(fit)} tone="match" icon="ribbon" />
            <SkillChipGroup title={t('detail.missingMust')} hint={t('detail.missingMustHint')} names={fit.missingRequiredSkills} tone="missing" />
            <SkillChipGroup title={t('detail.niceToHave')} hint={t('detail.niceToHaveHint')} names={fit.missingPreferredSkills} tone="bonus" />
            <SkillChipGroup title={t('detail.closeMatch')} hint={t('detail.closeMatchHint')} names={closeMatches(fit)} tone="bonus" />
            <SkillChipGroup title={t('detail.onlyListed')} hint={t('detail.onlyListedHint')} names={onlyListedSkills(fit)} tone="match" />
          </SectionCard>
        ) : !fit && (job.required_skills.length > 0 || job.preferred_skills.length > 0) ? (
          <SectionCard index={4} title={t('detail.skillsTheyWant')}>
            <SkillChipGroup title={t('detail.mustHave')} names={job.required_skills} tone="missing" />
            <SkillChipGroup title={t('detail.niceToHave')} names={job.preferred_skills} tone="bonus" />
          </SectionCard>
        ) : null}

        {gap.length > 0 ? (
          <SectionCard index={4} title={t('detail.gapTitle')} subtitle={t('detail.gapSubtitle')}>
            <SkillGapCard skills={gap} onHave={haveSkill} onLearn={learnSkill} />
          </SectionCard>
        ) : null}

        <SectionCard index={5} title={t('detail.tailorTitle')} subtitle={t('detail.tailorSubtitle')}>
          <Button
            title={t('detail.tailorButton')}
            variant="secondary"
            onPress={tailor}
            icon={<Ionicons name="color-wand-outline" size={iconSize.md} color={colors.text} />}
          />
        </SectionCard>

        {job.education ? (
          <SectionCard index={6} title={t('detail.education')}>
            <Text>{job.education}</Text>
          </SectionCard>
        ) : null}

        {job.description_text ? (
          <SectionCard index={6} title={t('detail.description')}>
            <JobDescription text={job.description_text} title={job.title} />
          </SectionCard>
        ) : null}

        <Button title={t('detail.remove')} variant="danger" onPress={() => setConfirmRemove(true)} testID="job-remove" />

        <Text variant="caption" muted center style={styles.footnote}>
          {t('detail.footnote')}
        </Text>
      </Screen>
      <ConfirmSheet
        visible={confirmRemove}
        title={t('detail.removeTitle')}
        message={t('detail.removeBody')}
        confirmLabel={t('detail.removeConfirm')}
        destructive
        loading={removing}
        onConfirm={remove}
        onCancel={() => setConfirmRemove(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  savedNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill },
  fitTop: { alignItems: 'center', gap: spacing.lg },
  verdict: { alignItems: 'center', gap: spacing.xs },
  delta: { marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill },
  skelChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ask: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  askRow: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  footnote: { paddingHorizontal: spacing.lg },
});
