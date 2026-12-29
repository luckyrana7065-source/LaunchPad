import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';
import { runQuery } from '@/lib/query';
import { assertConfigured, supabase } from '@/lib/supabase';
import { useResource } from '@/lib/store/use-resource';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { JOB_COLUMNS } from './api';
import { JobDescription } from './components/job-description';
import { JobHeader } from './components/job-header';
import { SectionCard } from './components/section-card';
import { SkillChipGroup } from './components/skill-chip-group';
import { toJobSummary } from './mappers';
import { checksLeft, fitChecks, listedStatus, openJobs, saveOpenJob } from './open-jobs';
import { useCheckFit } from './use-check-fit';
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
 * A job an employer posted on NaukriSwitch: what it asks for and the post, with "Check your Job
 * Fit" (one of the day's checks). Apply opens the employer's own page; Save puts it on their list.
 * Once it's on their list, its page there is the one shown, with the fit once checked.
 */
export function OpenJobScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [job, setJob] = useState<JobSummary | null>(() => openJobs.snapshot().data?.jobs.find((j) => j.id === id) ?? null);
  const [load, setLoad] = useState<Load>(() => (job ? 'ready' : 'loading'));
  const checks = useResource(fitChecks);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { apply, sheet } = useOpenJobApply({ onError: setError, onApplied: toListedJob });
  const { check, checking, sheets } = useCheckFit({ onError: setError });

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

  // Checks used elsewhere (a scan) since the last visit.
  useFocusEffect(
    useCallback(() => {
      fitChecks.load().catch(() => null);
    }, []),
  );
  const left = checksLeft(checks.data);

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

        <SectionCard index={1} title={t('open.fitCardTitle')} subtitle={left === null ? t('open.fitCardBodyUnknown') : left === 0 ? t('open.fitCardNone') : t('open.fitCardBody', { count: left })}>
          <Button
            title={t('open.checkFit')}
            onPress={() => check(job.id)}
            loading={checking === job.id}
            disabled={left === 0}
            accessibilityHint={t('open.checkFitHint')}
            icon={<Ionicons name="speedometer-outline" size={iconSize.md} color={left === 0 ? colors.textMuted : colors.primaryText} />}
            testID="open-job-check"
          />
        </SectionCard>

        {job.required_skills.length > 0 || job.preferred_skills.length > 0 ? (
          <SectionCard index={2} title={t('detail.skillsTheyWant')}>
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
            <JobDescription text={job.description_text} title={job.title} />
          </SectionCard>
        ) : null}

        <Text variant="caption" muted center style={styles.footnote}>
          {t(job.found_by_naukriswitch ? 'open.footnoteFound' : 'open.footnote')}
        </Text>
      </Screen>
      {sheet}
      {sheets}
    </>
  );
}

const styles = StyleSheet.create({
  footer: { gap: spacing.sm },
  footnote: { paddingHorizontal: spacing.lg },
});
