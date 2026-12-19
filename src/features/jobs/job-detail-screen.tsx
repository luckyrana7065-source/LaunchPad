import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { FitRing } from '@/features/career/components/fit-ring';
import { scoreColor } from '@/features/career/components/format';
import { toFriendlyError } from '@/lib/errors';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { getMyJob, getPrimaryResumeId, peekJobDetail, rescoreJob, setTrackerStatus } from './api';
import { CollapsibleText } from './components/collapsible-text';
import { JobFitBreakdown } from './components/job-fit-breakdown';
import { JobHeader } from './components/job-header';
import { KnockoutList } from './components/knockout-list';
import { SectionCard } from './components/section-card';
import { SkillChipGroup } from './components/skill-chip-group';
import { TrackerPicker } from './components/tracker-picker';
import { friendlyJobError, JobError, readFunctionError } from './errors';
import { fitVerdict } from './format';
import type { TrackerStatus, UserJobDetail } from './types';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

function messageFor(err: unknown): string {
  return err instanceof JobError ? friendlyJobError(err.code).message : toFriendlyError(err).message;
}

/** One matched job: header, Job Fit ring and breakdown, skills, description and actions. */
export function JobDetailScreen() {
  const params = useLocalSearchParams<{ id: string; fresh?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const fresh = params.fresh === '1';
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');

  const [detail, setDetail] = useState<UserJobDetail | null>(() => peekJobDetail(id));
  const [load, setLoad] = useState<LoadState>(() => (peekJobDetail(id) ? 'ready' : 'loading'));
  const [error, setError] = useState<string | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [askApplied, setAskApplied] = useState(false);

  useEffect(() => {
    let active = true;
    // With the scan result already on screen, a failed background refresh stays silent.
    const hasCached = peekJobDetail(id) !== null;
    getMyJob(id)
      .then((d) => {
        if (!active) return;
        if (d) {
          setDetail(d);
          setLoad('ready');
        } else {
          setLoad((prev) => (prev === 'ready' ? prev : 'missing'));
        }
      })
      .catch((err) => {
        if (!active || hasCached) return;
        setLoad('error');
        setError(messageFor(err));
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function recheck() {
    if (!detail) return;
    setRescoring(true);
    setError(null);
    try {
      const before = detail.fit?.score ?? null;
      const { fit } = await rescoreJob(id);
      setDetail((d) => (d ? { ...d, fit } : d));
      setDelta(before != null && fit ? fit.score - before : null);
      haptic.success();
    } catch (err) {
      haptic.error();
      setError(friendlyJobError(await readFunctionError(err)).message);
    } finally {
      setRescoring(false);
    }
  }

  async function changeStatus(status: TrackerStatus) {
    if (!detail) return;
    const previous = detail;
    setDetail({ ...detail, trackerStatus: status });
    setAskApplied(false);
    setSavingStatus(true);
    setError(null);
    try {
      const { appliedAt } = await setTrackerStatus(id, status, detail.appliedAt);
      setDetail((d) => (d ? { ...d, appliedAt } : d));
      if (status === 'offer') haptic.success();
    } catch (err) {
      setDetail(previous);
      haptic.error();
      setError(messageFor(err));
    } finally {
      setSavingStatus(false);
    }
  }

  async function apply() {
    const url = detail?.job.apply_url;
    if (!url) return;
    try {
      await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
      if (detail?.trackerStatus === 'saved') setAskApplied(true);
    } catch {
      setError(t('errors.openApplyFailed'));
    }
  }

  async function tailor() {
    setTailoring(true);
    try {
      const resumeId = await getPrimaryResumeId();
      if (resumeId) router.push({ pathname: '/(app)/resume/[id]', params: { id: resumeId, jobId: id } });
      else router.push('/(app)/resume/new');
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setTailoring(false);
    }
  }

  if (load === 'loading' || (!detail && load !== 'missing' && load !== 'error')) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <Screen>
          <View style={styles.center} accessibilityLabel={t('detail.loadingA11y')}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        </Screen>
      </>
    );
  }

  if (!detail) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <Screen footer={<Button title={t('detail.goToJobs')} onPress={() => router.replace('/(app)/jobs')} />}>
          <View style={styles.center}>
            <Ionicons name={load === 'error' ? 'cloud-offline-outline' : 'search-outline'} size={48} color={colors.textMuted} />
            <Text variant="heading" center>
              {load === 'error' ? t('detail.loadFailed') : t('detail.missingTitle')}
            </Text>
            <Text muted center>
              {load === 'error' ? (error ?? t('detail.tryAgain')) : t('detail.missingBody')}
            </Text>
          </View>
        </Screen>
      </>
    );
  }

  const { job, fit } = detail;
  const verdict = fit ? fitVerdict(fit.score) : null;

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Screen
        footer={
          job.apply_url ? (
            <Button title={t('detail.apply')} onPress={apply} icon={<Ionicons name="open-outline" size={18} color={colors.primaryText} />} testID="job-apply" />
          ) : null
        }
      >
        {fresh ? (
          <Animated.View entering={FadeInDown.duration(350)} style={[styles.savedNote, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="bookmark" size={16} color={colors.primary} />
            <Text variant="caption" color={colors.primary} style={styles.bold}>
              {t('detail.savedNote')}
            </Text>
          </Animated.View>
        ) : null}

        <JobHeader job={job} />
        <ErrorBanner message={error} />

        {fit ? (
          <SectionCard index={1}>
            <View style={styles.fitTop} accessible accessibilityLabel={t('detail.fitA11y', { score: fit.score, title: verdict?.title ?? '', body: verdict?.body ?? '' })}>
              <FitRing key={fit.score} score={fit.score} size={168} thickness={13} delay={200} />
              <Animated.View entering={FadeIn.delay(700)} style={styles.verdict}>
                <Text variant="heading" center color={scoreColor(fit.score, colors)}>
                  {verdict?.title}
                </Text>
                <Text muted center>
                  {verdict?.body}
                </Text>
                {delta != null && delta !== 0 ? (
                  <Animated.View entering={ZoomIn.springify()} style={[styles.delta, { backgroundColor: delta > 0 ? colors.success : colors.surfaceAlt }]}>
                    <Text variant="caption" color={delta > 0 ? colors.primaryText : colors.text} style={styles.bold}>
                      {t('detail.delta', { delta: delta > 0 ? `+${delta}` : `${delta}` })}
                    </Text>
                  </Animated.View>
                ) : null}
              </Animated.View>
            </View>
            <KnockoutList knockouts={fit.knockouts} />
            <Button title={t('detail.recheck')} variant="secondary" onPress={recheck} loading={rescoring} icon={<Ionicons name="refresh" size={16} color={colors.text} />} />
          </SectionCard>
        ) : (
          <SectionCard index={1} title={t('detail.noFitTitle')} subtitle={t('detail.noFitSubtitle')}>
            <Button title={t('detail.buildResume')} onPress={() => router.push('/(app)/resume/new')} />
            <Button title={t('detail.recheck')} variant="ghost" onPress={recheck} loading={rescoring} />
          </SectionCard>
        )}

        {askApplied ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} style={[styles.ask, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
            <Text variant="label">{t('detail.askApplied')}</Text>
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

        <SectionCard index={2} title={t('detail.statusTitle')}>
          <TrackerPicker value={detail.trackerStatus} onChange={changeStatus} disabled={savingStatus} />
        </SectionCard>

        {fit ? (
          <SectionCard index={3} title={t('detail.whyTitle')} subtitle={t('detail.whySubtitle')}>
            <JobFitBreakdown fit={fit} job={job} />
          </SectionCard>
        ) : null}

        {fit && (fit.matchedSkills.length > 0 || fit.missingRequiredSkills.length > 0 || fit.missingPreferredSkills.length > 0) ? (
          <SectionCard index={4} title={t('detail.skillsTitle')}>
            <SkillChipGroup title={t('detail.youHave')} names={fit.matchedSkills} tone="match" />
            <SkillChipGroup title={t('detail.missingMust')} hint={t('detail.missingMustHint')} names={fit.missingRequiredSkills} tone="missing" />
            <SkillChipGroup title={t('detail.niceToHave')} hint={t('detail.niceToHaveHint')} names={fit.missingPreferredSkills} tone="bonus" />
          </SectionCard>
        ) : !fit && (job.required_skills.length > 0 || job.preferred_skills.length > 0) ? (
          <SectionCard index={4} title={t('detail.skillsTheyWant')}>
            <SkillChipGroup title={t('detail.mustHave')} names={job.required_skills} tone="missing" />
            <SkillChipGroup title={t('detail.niceToHave')} names={job.preferred_skills} tone="bonus" />
          </SectionCard>
        ) : null}

        <SectionCard index={5} title={t('detail.tailorTitle')} subtitle={t('detail.tailorSubtitle')}>
          <Button
            title={t('detail.tailorButton')}
            variant="secondary"
            onPress={tailor}
            loading={tailoring}
            icon={<Ionicons name="color-wand-outline" size={18} color={colors.text} />}
          />
        </SectionCard>

        {job.education ? (
          <SectionCard index={6} title={t('detail.education')}>
            <Text>{job.education}</Text>
          </SectionCard>
        ) : null}

        {job.description_text ? (
          <SectionCard index={6} title={t('detail.description')}>
            <CollapsibleText text={job.description_text} />
          </SectionCard>
        ) : null}

        <Text variant="caption" muted center style={styles.footnote}>
          {t('detail.footnote')}
        </Text>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
  savedNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  bold: { fontWeight: '700' },
  fitTop: { alignItems: 'center', gap: spacing.lg },
  verdict: { alignItems: 'center', gap: spacing.xs },
  delta: { marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.pill },
  ask: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  askRow: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  footnote: { paddingHorizontal: spacing.lg },
});
