import type { StructureResponse } from '@contracts/ai-api.ts';
import type { ResumeContent } from '@contracts/resume.ts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { keepAnswers } from '@/lib/kept-answers';
import { useResource } from '@/lib/store/use-resource';
import { motion, spacing } from '@/theme/tokens';
import type { AiMeta } from '@contracts/ai-feedback';
import type { FeedbackTarget } from '@/features/ai-feedback/api';
import { myGoal } from '@/features/career/api';
import { AiError, structureResume } from '../ai-client';
import { canCreateResume, createResume, DEFAULT_TITLE, isResumeLimitError, TITLE_MAX, toFriendlyResumeError, validateContent } from '../api';
import { computeAtsScore } from '../ats-score';
import { AiWorking } from '../components/ai-working';
import { Page } from '../components/page';
import { ResumeLimitCard } from '../components/resume-limit-card';
import { prefillFromProfile } from '../prefill';
import { loadProfilePrefill, loadTargetKeywords } from '../sources';
import { PdfPickError } from './pdf-file';
import { pickResumePdf } from './pick-pdf';
import { ReadySummary } from './ready-summary';
import { MIN_ROUGH_CHARS, RoughNotesForm } from './rough-notes-form';
import { StartOptionCard } from './start-option-card';
import { useNotesDraft } from './use-notes-draft';
import { track } from '@/lib/observability';

/** What the AI read from a PDF or notes, until its résumé is saved: a failed save doesn't make it read them again. */
const readings = keepAnswers<StructureResponse>();

type Source = 'profile' | 'pdf' | 'rough';
type Step = 'choose' | 'rough' | 'working' | 'ready';
/** `feedback` and `notes` let the person rate how the AI read their résumé (and share the notes if they choose). */
type Created = { id: string; content: ResumeContent; warnings: string[]; source: Source; feedback?: FeedbackTarget; notes?: string };

/** Waiting-screen copy (translation keys) and roughly how long each source takes. */
const WORKING = {
  profile: {
    title: 'start.working.profile.title',
    steps: ['start.working.profile.s1', 'start.working.profile.s2', 'start.working.profile.s3'],
    ms: 3000,
  },
  pdf: {
    title: 'start.working.pdf.title',
    steps: [
      'start.working.pdf.s1',
      'start.working.pdf.s2',
      'start.working.pdf.s3',
      'start.working.pdf.s4',
      'start.working.pdf.s5',
      'start.working.pdf.s6',
    ],
    ms: 25_000,
  },
  rough: {
    title: 'start.working.rough.title',
    steps: [
      'start.working.rough.s1',
      'start.working.rough.s2',
      'start.working.rough.s3',
      'start.working.rough.s4',
      'start.working.rough.s5',
      'start.working.rough.s6',
    ],
    ms: 25_000,
  },
} as const;

export function titleFromHeadline(headline: string): string {
  const h = headline.trim();
  return h ? h.slice(0, TITLE_MAX) : DEFAULT_TITLE;
}

export function StartResume() {
  const { profile, session } = useAuth();
  const { t } = useTranslation('resume');
  const [step, setStep] = useState<Step>('choose');
  const [source, setSource] = useState<Source>('profile');
  // Rough notes are kept on the phone as they type; a restored draft reopens the notes step.
  const notesDraft = useNotesDraft(session?.user.id, () => setStep((s) => (s === 'choose' ? 'rough' : s)));
  const { notes, setNotes } = notesDraft;
  const [error, setError] = useState<string | null>(null);
  // Set when trying the same thing again can help (network, busy AI); shown as "Try again".
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [canCreate, setCanCreate] = useState(true);
  const { data: goal } = useResource(myGoal);

  useEffect(() => {
    let active = true;
    canCreateResume()
      .then((ok) => active && setCanCreate(ok))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const save = async (src: Source, content: ResumeContent, warnings: string[], roleId: string | null, ai?: { meta?: AiMeta; notes?: string }) => {
    // Saved with its ATS score (same keywords as the editor), so the list never shows "ATS –".
    const ats_score = await computeAtsScore(validateContent(content), { roleId, jobId: null }, loadTargetKeywords);
    const row = await createResume({ content, title: titleFromHeadline(content.headline), target_role_id: roleId, ats_score });
    haptic.success();
    track('resume_created', { source: src });
    const feedback: FeedbackTarget | undefined = ai?.meta ? { meta: ai.meta, feature: 'resume_structure' } : undefined;
    setCreated({ id: row.id, content: row.content, warnings, source: src, feedback, notes: ai?.notes });
    setStep('ready');
  };

  const fail = (back: Step, err: unknown, again: () => void) => {
    haptic.error();
    // At the limit the card below explains it and offers the way out, so no banner too.
    if (isResumeLimitError(err)) {
      setCanCreate(false);
      setError(null);
      setRetry(null);
      return setStep('choose');
    }
    const friendly = err instanceof AiError || err instanceof PdfPickError ? null : toFriendlyResumeError(err);
    const retryable = err instanceof AiError ? err.retryable : err instanceof PdfPickError ? true : !!friendly?.retryable;
    setError(friendly ? friendly.message : (err as Error).message);
    setRetry(() => (retryable ? again : null));
    setStep(back);
  };

  const clearError = () => {
    setError(null);
    setRetry(null);
  };

  const startFromProfile = async () => {
    clearError();
    setSource('profile');
    setStep('working');
    try {
      const data = await loadProfilePrefill(profile);
      const { resume, warnings } = prefillFromProfile(data.source);
      await save('profile', resume, warnings, data.targetRoleId);
    } catch (err) {
      fail('choose', err, startFromProfile);
    }
  };

  const startFromPdf = async () => {
    clearError();
    try {
      const picked = await pickResumePdf();
      if (picked) await readPdf(picked.base64);
    } catch (err) {
      fail('choose', err, startFromPdf);
    }
  };

  const readPdf = async (base64: string) => {
    clearError();
    setSource('pdf');
    setStep('working');
    try {
      const res = await readings.get(base64, () => structureResume({ kind: 'pdf', base64 }, goal?.title ?? undefined));
      await save('pdf', res.resume, res.warnings, goal?.roleId ?? null, { meta: res.meta });
      readings.used(base64);
    } catch (err) {
      fail('choose', err, () => readPdf(base64));
    }
  };

  const startFromNotes = async () => {
    if (notes.trim().length < MIN_ROUGH_CHARS) {
      setError(t('start.tooShort', { min: MIN_ROUGH_CHARS }));
      setRetry(null);
      return;
    }
    clearError();
    setSource('rough');
    setStep('working');
    try {
      const text = notes.trim();
      const res = await readings.get(text, () => structureResume({ kind: 'rough', text }, goal?.title ?? undefined));
      await save('rough', res.resume, res.warnings, goal?.roleId ?? null, { meta: res.meta, notes: text });
      readings.used(text);
      await notesDraft.finish();
    } catch (err) {
      fail('rough', err, startFromNotes);
    }
  };

  const openEditor = () => {
    if (created) router.replace({ pathname: '/(app)/resume/[id]', params: { id: created.id } });
  };

  const title = t(step === 'rough' ? 'start.titles.rough' : step === 'ready' ? 'start.titles.ready' : 'start.titles.new');
  const onBack =
    step === 'rough'
      ? () => {
          clearError();
          setStep('choose');
        }
      : undefined;

  const footer =
    step === 'rough' ? (
      <Button title={t('start.submitNotes')} onPress={startFromNotes} disabled={notes.trim().length < MIN_ROUGH_CHARS} testID="rough-submit" />
    ) : step === 'ready' ? (
      <Button title={t('start.openResume')} onPress={openEditor} testID="open-editor" />
    ) : undefined;

  return (
    <Page title={title} onBack={onBack} footer={footer}>
      {step === 'choose' ? (
        <>
          <Animated.View entering={FadeIn.duration(motion.slow)} style={styles.intro}>
            <Text variant="title" accessibilityRole="header">
              {t('start.heading')}
            </Text>
            <Text muted>{t('start.subheading')}</Text>
          </Animated.View>
          <ErrorBanner message={error} onRetry={retry ?? undefined} />
          {!canCreate ? <ResumeLimitCard onDelete={() => router.replace({ pathname: '/(app)/(tabs)/resume', params: { pick: 'delete' } })} /> : null}
          <View style={styles.cards}>
            <StartOptionCard
              index={0}
              emoji="🙋"
              title={t('start.options.profile.title')}
              body={t('start.options.profile.body')}
              badge={t('start.options.profile.badge')}
              highlight
              disabled={!canCreate}
              onPress={startFromProfile}
              testID="start-profile"
            />
            <StartOptionCard
              index={1}
              emoji="📄"
              title={t('start.options.pdf.title')}
              body={t('start.options.pdf.body')}
              disabled={!canCreate}
              onPress={startFromPdf}
              testID="start-pdf"
            />
            <StartOptionCard
              index={2}
              emoji="📝"
              title={t('start.options.rough.title')}
              body={t('start.options.rough.body')}
              disabled={!canCreate}
              onPress={() => {
                clearError();
                setStep('rough');
              }}
              testID="start-rough"
            />
          </View>
          <Text variant="caption" muted center>
            {t('start.privacy')}
          </Text>
        </>
      ) : null}

      {step === 'rough' ? (
        <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.rough}>
          <View style={styles.intro}>
            <Text variant="title" accessibilityRole="header">
              {t('rough.heading')}
            </Text>
            <Text muted>{t('rough.subheading')}</Text>
          </View>
          <ErrorBanner message={error} onRetry={retry ?? undefined} />
          <RoughNotesForm value={notes} onChange={setNotes} restoredAt={notesDraft.restoredAt} onClear={notesDraft.clear} />
        </Animated.View>
      ) : null}

      {step === 'working' ? (
        <AiWorking
          title={t(WORKING[source].title)}
          steps={WORKING[source].steps.map((key) => t(key))}
          expectedMs={WORKING[source].ms}
        />
      ) : null}

      {step === 'ready' && created ? <ReadySummary content={created.content} warnings={created.warnings} source={created.source} feedback={created.feedback} notes={created.notes} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  cards: { gap: spacing.md },
  rough: { gap: spacing.lg },
});
