import { extractJdKeywords } from '@contracts/job-fit.ts';
import type { TailorChange, TailorResponse } from '@contracts/ai-api.ts';
import type { ResumeContent } from '@contracts/resume.ts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { SlowHint } from '@/components/ui/slow-hint';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { sendImplicitFeedback, type FeedbackTarget } from '@/features/ai-feedback/api';
import { track } from '@/lib/observability';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AiError, tailorResume } from '../ai-client';
import { resumeLimitMessage, toFriendlyResumeError } from '../api';
import { Page } from '../components/page';
import { jobAtsKeywords } from '../sources';
import { applyTailorChanges, changeOwner } from './apply';
import { wordDiff } from './diff';
import { scoresFor, type FitContext } from './preview';
import { loadTailorContext, saveTailoredResume, tailorings, tailorKey, type TailorContext } from './api';

/** Longer than nearly every tailoring takes. */
const SLOW_MS = 25_000;

type Phase =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'missing' }
  | { kind: 'noResume' }
  | { kind: 'limit' }
  | { kind: 'nothingToTailor'; resumeId: string }
  | { kind: 'working'; ctx: TailorContext }
  | { kind: 'aiFailed'; ctx: TailorContext; error: AiError }
  | { kind: 'ready'; ctx: TailorContext; result: TailorResponse };

function hasTailorableText(r: ResumeContent): boolean {
  return !!r.summary.trim() || [...r.experience, ...r.projects].some((e) => e.bullets.some((b) => b.trim()));
}

function param(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ?? '';
}

/** Before (removed words struck through) and after (new words highlighted), word by word. */
function DiffView({ change }: { change: TailorChange }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const parts = useMemo(() => wordDiff(change.original, change.improved), [change.original, change.improved]);
  return (
    <View style={styles.diff}>
      {change.original.trim() ? (
        <>
          <Text variant="overline" muted>
            {t('tailor.before')}
          </Text>
          <Text muted>
            {parts
              .filter((p) => p.kind !== 'added')
              .map((p, i) => (
                <Text key={i} muted style={p.kind === 'removed' ? styles.strike : undefined}>
                  {`${i ? ' ' : ''}${p.text}`}
                </Text>
              ))}
          </Text>
        </>
      ) : null}
      <Text variant="overline" color={colors.success}>
        {t('tailor.after')}
      </Text>
      <Text>
        {parts
          .filter((p) => p.kind !== 'removed')
          .map((p, i) => (
            <Text key={i} style={p.kind === 'added' ? [styles.added, { backgroundColor: colors.successSoft }] : undefined}>
              {`${i ? ' ' : ''}${p.text}`}
            </Text>
          ))}
      </Text>
    </View>
  );
}

/** "75% → 84%" for Job Fit and "79 → 91" for ATS, updated as changes are accepted or skipped. */
function ScoreRow({ label, before, after, unit }: { label: string; before: number | null; after: number | null; unit: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  if (before === null || after === null) return null;
  const gain = after - before;
  const color = gain > 0 ? colors.success : gain < 0 ? colors.danger : colors.text;
  return (
    <View
      style={styles.score}
      accessible
      accessibilityLabel={t('tailor.scoreA11y', { label, before: `${before}${unit}`, after: `${after}${unit}` })}
    >
      <Text variant="label" muted>
        {label}
      </Text>
      <Text variant="metricSmall">
        <Text variant="metricSmall" muted>{`${before}${unit} → `}</Text>
        <Text variant="metricSmall" color={color}>{`${after}${unit}`}</Text>
      </Text>
    </View>
  );
}

function LoadingSkeleton({ label }: { label: string }) {
  return (
    <Skeleton label={label} testID="tailor-loading">
      <SkeletonBlock height={72} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.skeletonCard}>
          <SkeletonText lines={3} />
        </View>
      ))}
    </Skeleton>
  );
}

/**
 * Tailor a résumé to one saved job: the AI proposes a summary and a few bullets in the job's
 * words, the person accepts or skips each, and the Job Fit and ATS scores update live. Saving
 * writes a separate copy for this job (or updates the existing one); the main résumé never changes.
 */
export function TailorScreen() {
  const params = useLocalSearchParams<{ jobId?: string }>();
  const jobId = param(params.jobId);
  const { t } = useTranslation(['resume', 'jobs', 'common']);
  const { colors } = useTheme();
  const [phase, setPhase] = useState<Phase>(() => (jobId ? { kind: 'loading' } : { kind: 'missing' }));
  const [accepted, setAccepted] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Load everything, then ask the AI once. A retry after an AI failure skips the reload.
  useEffect(() => {
    let active = true;
    const run = async () => {
      let ctx: TailorContext;
      if (phase.kind === 'aiFailed') {
        ctx = phase.ctx;
      } else {
        const loaded = await loadTailorContext(jobId);
        if (!active) return;
        if (!loaded.detail) return setPhase({ kind: 'missing' });
        if (!loaded.source) return setPhase({ kind: 'noResume' });
        if (!loaded.canSave) return setPhase({ kind: 'limit' });
        if (!hasTailorableText(loaded.source.content)) return setPhase({ kind: 'nothingToTailor', resumeId: loaded.source.id });
        ctx = { ...loaded, detail: loaded.detail, source: loaded.source };
      }
      setPhase({ kind: 'working', ctx });
      const job = ctx.detail.job;
      try {
        const result = await tailorings.get(tailorKey(ctx), () =>
          tailorResume(ctx.source.content, {
            title: job.title,
            company: job.company_name,
            requiredSkills: job.required_skills,
            preferredSkills: job.preferred_skills,
            keywords: extractJdKeywords(job.description_text),
          }),
        );
        if (!active) return;
        setAccepted(new Set(result.changes.map((_, i) => i)));
        setPhase({ kind: 'ready', ctx, result });
        haptic.success();
        announce(t('tailor.save', { count: result.changes.length }));
      } catch (err) {
        if (!active) return;
        haptic.error();
        setPhase({ kind: 'aiFailed', ctx, error: err instanceof AiError ? err : new AiError('internal_error') });
      }
    };
    if (!jobId) return;
    run().catch((err: unknown) => {
      if (active) setPhase({ kind: 'failed', message: toFriendlyResumeError(err).message });
    });
    return () => {
      active = false;
    };
    // `phase` is read only to reuse a loaded context on retry; re-running on every phase change would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, attempt]);

  const ready = phase.kind === 'ready' ? phase : null;
  const fitCtx = useMemo<FitContext | null>(
    () => (ready ? { job: ready.ctx.detail.job, skillNames: ready.ctx.skillNames, onboarding: ready.ctx.onboarding, progress: ready.ctx.progress, now: new Date() } : null),
    [ready],
  );
  const atsKeywords = useMemo(() => (ready ? jobAtsKeywords(ready.ctx.detail.job) : []), [ready]);
  const before = useMemo(() => (ready && fitCtx ? scoresFor(ready.ctx.source.content, fitCtx, atsKeywords) : null), [ready, fitCtx, atsKeywords]);
  const tailored = useMemo(() => (ready ? applyTailorChanges(ready.ctx.source.content, ready.result.changes, accepted) : null), [ready, accepted]);
  const after = useMemo(() => (tailored && fitCtx ? scoresFor(tailored, fitCtx, atsKeywords) : null), [tailored, fitCtx, atsKeywords]);
  const feedback: FeedbackTarget | undefined = ready?.result.meta ? { meta: ready.result.meta, feature: 'resume_tailor' } : undefined;

  const retry = () => {
    setSaveError(null);
    if (phase.kind !== 'aiFailed') setPhase({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  function toggle(i: number) {
    haptic.select();
    setAccepted((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  async function save() {
    if (!ready || !tailored || !after) return;
    setSaving(true);
    setSaveError(null);
    try {
      const job = ready.ctx.detail.job;
      const id = await saveTailoredResume({ ctx: ready.ctx, job, content: tailored, atsScore: after.ats });
      tailorings.used(tailorKey(ready.ctx));
      ready.result.changes.forEach((_, i) => sendImplicitFeedback(feedback, accepted.has(i) ? 'accepted' : 'rejected', i));
      track('resume_tailored', {
        offered: ready.result.changes.length,
        accepted: accepted.size,
        fitGain: before?.fit != null && after.fit != null ? after.fit - before.fit : null,
        copy: ready.ctx.copy ? 'updated' : 'new',
      });
      haptic.success();
      announce(t('tailor.saved'));
      router.replace({ pathname: '/(app)/resume/[id]', params: { id, jobId: job.id } });
    } catch (err) {
      haptic.error();
      setSaveError(toFriendlyResumeError(err).message || t('tailor.saveFailed'));
      setSaving(false);
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace(jobId ? { pathname: '/(app)/jobs/[id]', params: { id: jobId } } : '/(app)/(tabs)/jobs'));

  const footer =
    ready && ready.result.changes.length > 0 ? (
      <Button
        title={accepted.size ? t('tailor.save', { count: accepted.size }) : t('tailor.saveNone')}
        onPress={save}
        loading={saving}
        disabled={!accepted.size}
        testID="tailor-save"
      />
    ) : undefined;

  return (
    <Page title={t('tailor.title')} onBack={back} footer={footer}>
      {phase.kind === 'loading' ? <LoadingSkeleton label={t('tailor.loading')} /> : null}

      {phase.kind === 'failed' ? <ErrorState title={t('tailor.loadFailed')} message={phase.message} onRetry={retry} testID="tailor-failed" /> : null}

      {phase.kind === 'missing' ? (
        <EmptyState title={t('tailor.missingJob')} actionLabel={t('jobs:detail.goToJobs')} onAction={() => router.replace('/(app)/(tabs)/jobs')} />
      ) : null}

      {phase.kind === 'noResume' ? (
        <EmptyState title={t('tailor.noResumeTitle')} body={t('tailor.noResumeBody')} actionLabel={t('tailor.makeResume')} onAction={() => router.replace('/(app)/resume/new')} />
      ) : null}

      {phase.kind === 'limit' ? (
        <EmptyState title={t('tailor.limitTitle')} body={resumeLimitMessage()} actionLabel={t('tailor.manageResumes')} onAction={() => router.replace('/(app)/(tabs)/resume')} testID="tailor-limit" />
      ) : null}

      {phase.kind === 'nothingToTailor' ? (
        <EmptyState
          title={t('tailor.title')}
          body={t('tailor.emptyResumeBody')}
          actionLabel={t('tailor.openResume')}
          onAction={() => router.replace({ pathname: '/(app)/resume/[id]', params: { id: phase.resumeId, jobId } })}
        />
      ) : null}

      {phase.kind === 'working' ? (
        <Card tone="soft" testID="tailor-working">
          <View style={styles.working}>
            <Spinner />
            <View style={styles.flex}>
              <Text variant="label" accessibilityLiveRegion="polite">
                {t('tailor.working', { title: phase.ctx.detail.job.title })}
              </Text>
              <Text variant="caption" muted>
                {t('tailor.workingHint')}
              </Text>
            </View>
          </View>
          <SlowHint text={t('aiWorking.slow')} afterMs={SLOW_MS} />
        </Card>
      ) : null}

      {phase.kind === 'aiFailed' ? <ErrorState message={phase.error.message} onRetry={phase.error.retryable ? retry : undefined} testID="tailor-ai-failed" /> : null}

      {ready && ready.result.changes.length === 0 ? (
        <EmptyState
          title={t('tailor.nothingTitle')}
          body={t('tailor.nothingBody')}
          actionLabel={t('tailor.openResume')}
          onAction={() => router.replace({ pathname: '/(app)/resume/[id]', params: { id: ready.ctx.source.id, jobId } })}
        />
      ) : null}

      {ready && ready.result.changes.length > 0 ? (
        <>
          <Card tone="brand" testID="tailor-scores">
            <View style={styles.scores}>
              <ScoreRow label={t('tailor.jobFit')} before={before?.fit ?? null} after={after?.fit ?? null} unit="%" />
              <ScoreRow label={t('tailor.ats')} before={before?.ats ?? null} after={after?.ats ?? null} unit="" />
            </View>
            <Text variant="caption" muted>
              {ready.ctx.copy ? t('tailor.updateNote') : t('tailor.copyNote')}
            </Text>
          </Card>

          {ready.result.removed > 0 ? (
            <View style={[styles.note, { backgroundColor: colors.warningSoft }]}>
              <Text variant="caption" color={colors.warning}>
                {t('tailor.removed', { count: ready.result.removed })}
              </Text>
            </View>
          ) : null}

          {ready.result.changes.map((c, i) => {
            const on = accepted.has(i);
            const owner = changeOwner(ready.ctx.source.content, c);
            return (
              <Animated.View key={i} entering={FadeInDown.delay(motion.stagger * i).duration(motion.base)}>
                <Card style={!on ? styles.skippedCard : undefined} testID={`tailor-change-${i}`}>
                  <Text variant="label">{c.kind === 'summary' ? t('tailor.summaryLabel') : owner}</Text>
                  <DiffView change={c} />
                  {c.why ? (
                    <Text variant="caption" muted>
                      {t('tailor.why', { why: c.why })}
                    </Text>
                  ) : null}
                  <View style={styles.actions}>
                    <Chip
                      label={on ? t('tailor.accepted') : t('tailor.accept')}
                      tone={on ? 'success' : 'neutral'}
                      selected={on}
                      role="checkbox"
                      onPress={() => toggle(i)}
                      testID={`tailor-toggle-${i}`}
                    />
                    {on ? null : (
                      <Text variant="caption" muted>
                        {t('tailor.skipped')}
                      </Text>
                    )}
                  </View>
                </Card>
              </Animated.View>
            );
          })}

          <ErrorBanner message={saveError} onRetry={save} />
          <FeedbackBar target={feedback} question="tailor" testID="tailor-feedback" />
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  working: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  scores: { flexDirection: 'row', gap: spacing.xl, flexWrap: 'wrap' },
  score: { gap: spacing.xs },
  note: { borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  diff: { gap: spacing.xs },
  strike: { textDecorationLine: 'line-through' },
  added: { borderRadius: radius.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  skippedCard: { opacity: 0.6 },
  skeletonCard: { gap: spacing.sm, paddingVertical: spacing.md },
});
