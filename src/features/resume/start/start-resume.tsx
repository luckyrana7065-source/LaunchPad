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
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AiError, structureResume } from '../ai-client';
import { canCreateResume, createResume, DEFAULT_TITLE, resumeLimitMessage, TITLE_MAX, toFriendlyResumeError } from '../api';
import { AiWorking } from '../components/ai-working';
import { Page } from '../components/page';
import { prefillFromProfile } from '../prefill';
import { loadOnboarding, loadProfilePrefill, loadRoleTitle } from '../sources';
import { PdfPickError } from './pdf-file';
import { pickResumePdf } from './pick-pdf';
import { ReadySummary } from './ready-summary';
import { MIN_ROUGH_CHARS, RoughNotesForm } from './rough-notes-form';
import { StartOptionCard } from './start-option-card';

type Source = 'profile' | 'pdf' | 'rough';
type Step = 'choose' | 'rough' | 'working' | 'ready';
type Created = { id: string; content: ResumeContent; warnings: string[]; source: Source };
type Target = { roleId: string | null; roleTitle: string | null };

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
  const { profile } = useAuth();
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const [step, setStep] = useState<Step>('choose');
  const [source, setSource] = useState<Source>('profile');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [canCreate, setCanCreate] = useState(true);
  const [target, setTarget] = useState<Target>({ roleId: null, roleTitle: null });

  useEffect(() => {
    let active = true;
    canCreateResume().then((ok) => active && setCanCreate(ok));
    loadOnboarding()
      .then(async (ob) => {
        const roleId = ob?.target_role_id ?? null;
        const roleTitle = await loadRoleTitle(roleId).catch(() => null);
        if (active) setTarget({ roleId, roleTitle });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const save = async (src: Source, content: ResumeContent, warnings: string[], roleId: string | null) => {
    const row = await createResume({ content, title: titleFromHeadline(content.headline), target_role_id: roleId });
    haptic.success();
    setCreated({ id: row.id, content: row.content, warnings, source: src });
    setStep('ready');
  };

  const fail = (back: Step, err: unknown) => {
    haptic.error();
    const message = err instanceof AiError || err instanceof PdfPickError ? err.message : toFriendlyResumeError(err).message;
    setError(message);
    setStep(back);
  };

  const startFromProfile = async () => {
    setError(null);
    setSource('profile');
    setStep('working');
    try {
      const data = await loadProfilePrefill(profile);
      const { resume, warnings } = prefillFromProfile(data.source);
      await save('profile', resume, warnings, data.targetRoleId);
    } catch (err) {
      fail('choose', err);
    }
  };

  const startFromPdf = async () => {
    setError(null);
    let picked;
    try {
      picked = await pickResumePdf();
    } catch (err) {
      return fail('choose', err);
    }
    if (!picked) return;
    setSource('pdf');
    setStep('working');
    try {
      const res = await structureResume({ kind: 'pdf', base64: picked.base64 }, target.roleTitle ?? undefined);
      await save('pdf', res.resume, res.warnings, target.roleId);
    } catch (err) {
      fail('choose', err);
    }
  };

  const startFromNotes = async () => {
    if (notes.trim().length < MIN_ROUGH_CHARS) {
      setError(t('start.tooShort', { min: MIN_ROUGH_CHARS }));
      return;
    }
    setError(null);
    setSource('rough');
    setStep('working');
    try {
      const res = await structureResume({ kind: 'rough', text: notes.trim() }, target.roleTitle ?? undefined);
      await save('rough', res.resume, res.warnings, target.roleId);
    } catch (err) {
      fail('rough', err);
    }
  };

  const openEditor = () => {
    if (created) router.replace({ pathname: '/(app)/resume/[id]', params: { id: created.id } });
  };

  const title = t(step === 'rough' ? 'start.titles.rough' : step === 'ready' ? 'start.titles.ready' : 'start.titles.new');
  const onBack =
    step === 'rough'
      ? () => {
          setError(null);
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
          <Animated.View entering={FadeIn.duration(300)} style={styles.intro}>
            <Text variant="title">{t('start.heading')}</Text>
            <Text muted>{t('start.subheading')}</Text>
          </Animated.View>
          <ErrorBanner message={error} />
          {!canCreate ? (
            <Animated.View entering={FadeInDown} style={[styles.limit, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text variant="label">{resumeLimitMessage()}</Text>
              <Button title={t('start.manage')} variant="secondary" onPress={() => router.replace('/(app)/resume')} />
            </Animated.View>
          ) : null}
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
                setError(null);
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
        <Animated.View entering={FadeInDown.duration(350)} style={styles.rough}>
          <View style={styles.intro}>
            <Text variant="title">{t('rough.heading')}</Text>
            <Text muted>{t('rough.subheading')}</Text>
          </View>
          <ErrorBanner message={error} />
          <RoughNotesForm value={notes} onChange={setNotes} />
        </Animated.View>
      ) : null}

      {step === 'working' ? (
        <AiWorking
          title={t(WORKING[source].title)}
          steps={WORKING[source].steps.map((key) => t(key))}
          expectedMs={WORKING[source].ms}
        />
      ) : null}

      {step === 'ready' && created ? <ReadySummary content={created.content} warnings={created.warnings} source={created.source} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  cards: { gap: spacing.md },
  rough: { gap: spacing.lg },
  limit: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
});
