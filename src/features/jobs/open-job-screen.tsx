import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { FitRing } from '@/features/career/components/fit-ring';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';
import { runQuery } from '@/lib/query';
import { assertConfigured, supabase } from '@/lib/supabase';
import { iconSize, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { JOB_COLUMNS } from './api';
import { CollapsibleText } from './components/collapsible-text';
import { JobFitBreakdown } from './components/job-fit-breakdown';
import { JobHeader } from './components/job-header';
import { KnockoutList } from './components/knockout-list';
import { SectionCard } from './components/section-card';
import { SkillChipGroup } from './components/skill-chip-group';
import { fitColor } from './components/tones';
import { closeMatches, onlyListedSkills } from './fit-copy';
import { fitVerdict } from './format';
import { toJobSummary } from './mappers';
import { type FitBasis, fitOpenJobs, listedStatus, loadFitBasis, openJobs, saveOpenJob } from './open-jobs';
import { useOpenJobApply } from './use-open-job-apply';

type Load = 'loading' | 'ready' | 'missing' | 'error';

/** A live job if this person may see it (the access rules decide), else null. */
async function readOpenJob(id: string): Promise<JobSummary | null> {
  assertConfigured();
  const row = await runQuery<unknown>(() =>
    supabase.from('jobs').select(JOB_COLUMNS).eq('id', id).eq('source', 'employer_posted').eq('status', 'active').maybeSingle(),
  );
  return row ? toJobSummary(row) : null;
}

/** Goes to the job's page on the person's list, where its fit, status and notes are saved. */
const toListedJob = (id: string) => router.replace({ pathname: '/(app)/jobs/[id]', params: { id } });

/**
 * A job an employer posted on NaukriSwitch: the person's Job Fit and why, the skills, the post.
 * Apply opens the employer's own page; Save puts it on their list. Once it's on their list, its
 * page there is the one shown.
 */
export function OpenJobScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [job, setJob] = useState<JobSummary | null>(() => openJobs.snapshot().data?.find((j) => j.id === id) ?? null);
  const [load, setLoad] = useState<Load>(() => (job ? 'ready' : 'loading'));
  const [basis, setBasis] = useState<FitBasis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { apply, sheet } = useOpenJobApply({ onError: setError, onApplied: toListedJob });

  useEffect(() => {
    // Already on their list: show it there, with their status and notes.
    if (listedStatus(id)) {
      toListedJob(id);
      return;
    }
    // Already in the list (with its description): no query of its own. Opened from a link: read it.
    if (job && attempt === 0) return;
    let active = true;
    readOpenJob(id)
      .then((j) => {
        if (!active) return;
        setJob(j);
        setLoad(j ? 'ready' : 'missing');
      })
      .catch((err) => {
        if (!active) return;
        if (!job) {
          setLoad('error');
          setError(toFriendlyError(err).message);
        }
      });
    return () => {
      active = false;
    };
    // `job` is the first value only: a background refresh never shows an error over it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);

  // Read again on each visit: the résumé or skills may have changed since.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadFitBasis().then((b) => active && setBasis(b));
      return () => {
        active = false;
      };
    }, []),
  );

  const fit = useMemo(() => (job && basis ? fitOpenJobs([job], basis)[0].fit : null), [job, basis]);
  const verdict = fit ? fitVerdict(fit.score) : null;

  async function save() {
    if (!job) return;
    setSaving(true);
    setError(null);
    try {
      await saveOpenJob(job.id);
      haptic.success();
      track('open_job_saved', {});
      toListedJob(job.id);
    } catch (err) {
      haptic.error();
      setError(toFriendlyError(err).message);
    } finally {
      setSaving(false);
    }
  }

  if (load === 'loading') {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <Skeleton label={t('open.loadingA11y')}>
          <SkeletonBlock width={56} height={56} round />
          <SkeletonText lines={2} />
          <SkeletonBlock height={200} />
        </Skeleton>
      </Screen>
    );
  }
  if (load === 'error' || load === 'missing' || !job) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {load === 'error' ? (
          <ErrorState
            title={t('open.loadFailed')}
            message={error ?? ''}
            onRetry={() => {
              setLoad('loading');
              setAttempt((a) => a + 1);
            }}
          />
        ) : (
          <EmptyState art="magnifier" title={t('open.goneTitle')} body={t('open.goneBody')} actionLabel={t('open.backToJobs')} onAction={() => router.back()} />
        )}
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Screen
        footer={
          <View style={styles.footer}>
            {job.apply_url ? (
              <Button
                title={t('open.applyOnSite')}
                onPress={() => apply(job)}
                icon={<Ionicons name="open-outline" size={iconSize.md} color={colors.primaryText} />}
                testID="open-job-apply"
              />
            ) : null}
            <Button title={t('open.save')} variant="secondary" onPress={save} loading={saving} icon={<Ionicons name="bookmark-outline" size={iconSize.md} color={colors.text} />} testID="open-job-save" />
          </View>
        }
      >
        <JobHeader job={job} still />
        <ErrorBanner message={error} />

        {fit ? (
          <SectionCard index={1}>
            <View style={styles.fitTop} accessible accessibilityLabel={t('detail.fitA11y', { score: fit.score, title: verdict?.title ?? '', body: verdict?.body ?? '' })}>
              <FitRing key={fit.score} score={fit.score} size={168} thickness={13} delay={200} />
              <Animated.View entering={FadeIn.duration(motion.base)} style={styles.verdict}>
                <Text variant="heading" center color={fitColor(fit.score, colors)}>
                  {verdict?.title}
                </Text>
                <Text muted center>
                  {verdict?.body}
                </Text>
              </Animated.View>
            </View>
            <KnockoutList knockouts={fit.knockouts} />
          </SectionCard>
        ) : basis ? (
          <SectionCard index={1} title={t('detail.noFitTitle')} subtitle={t('detail.noFitSubtitle')}>
            <Button title={t('detail.buildResume')} onPress={() => router.push('/(app)/resume/new')} />
          </SectionCard>
        ) : null}

        {fit ? (
          <SectionCard index={2} title={t('detail.whyTitle')} subtitle={t('detail.whySubtitle')}>
            <JobFitBreakdown fit={fit} job={job} />
          </SectionCard>
        ) : null}

        {fit && (fit.matchedSkills.length > 0 || fit.missingRequiredSkills.length > 0 || fit.missingPreferredSkills.length > 0) ? (
          <SectionCard index={3} title={t('detail.skillsTitle')}>
            <SkillChipGroup title={t('detail.youHave')} names={fit.matchedSkills} tone="match" />
            <SkillChipGroup title={t('detail.missingMust')} hint={t('detail.missingMustHint')} names={fit.missingRequiredSkills} tone="missing" />
            <SkillChipGroup title={t('detail.niceToHave')} hint={t('detail.niceToHaveHint')} names={fit.missingPreferredSkills} tone="bonus" />
            <SkillChipGroup title={t('detail.closeMatch')} hint={t('detail.closeMatchHint')} names={closeMatches(fit)} tone="bonus" />
            <SkillChipGroup title={t('detail.onlyListed')} hint={t('detail.onlyListedHint')} names={onlyListedSkills(fit)} tone="match" />
          </SectionCard>
        ) : !fit && (job.required_skills.length > 0 || job.preferred_skills.length > 0) ? (
          <SectionCard index={3} title={t('detail.skillsTheyWant')}>
            <SkillChipGroup title={t('detail.mustHave')} names={job.required_skills} tone="missing" />
            <SkillChipGroup title={t('detail.niceToHave')} names={job.preferred_skills} tone="bonus" />
          </SectionCard>
        ) : null}

        {job.education ? (
          <SectionCard index={4} title={t('detail.education')}>
            <Text>{job.education}</Text>
          </SectionCard>
        ) : null}

        {job.description_text ? (
          <SectionCard index={4} title={t('detail.description')}>
            <CollapsibleText text={job.description_text} />
          </SectionCard>
        ) : null}

        <Text variant="caption" muted center style={styles.footnote}>
          {t('open.footnote')}
        </Text>
      </Screen>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  footer: { gap: spacing.sm },
  fitTop: { alignItems: 'center', gap: spacing.lg },
  verdict: { alignItems: 'center', gap: spacing.xs },
  footnote: { paddingHorizontal: spacing.lg },
});
