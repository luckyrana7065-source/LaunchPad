import type { ResumeContent } from '@contracts/resume.ts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { canCreateResume, createResume, DEFAULT_TITLE, RESUME_LIMIT_MESSAGE, TITLE_MAX, toFriendlyResumeError } from '../api';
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

const WORKING: Record<Source, { title: string; steps: string[]; ms: number }> = {
  profile: { title: 'Setting things up', steps: ['Gathering your profile…', 'Adding your skills…', 'Almost there…'], ms: 3000 },
  pdf: {
    title: 'Reading your résumé',
    steps: ['Opening your PDF…', 'Finding your experience…', 'Spotting your skills…', 'Organising sections for ATS…', 'Polishing the details…', 'Almost there…'],
    ms: 25_000,
  },
  rough: {
    title: 'Writing your résumé',
    steps: ['Reading your notes…', 'Finding your experience…', 'Turning notes into bullet points…', 'Grouping your skills…', 'Checking ATS rules…', 'Almost there…'],
    ms: 25_000,
  },
};

export function titleFromHeadline(headline: string): string {
  const h = headline.trim();
  return h ? h.slice(0, TITLE_MAX) : DEFAULT_TITLE;
}

export function StartResume() {
  const { profile } = useAuth();
  const { colors } = useTheme();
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
      setError(`Please write a bit more (at least ${MIN_ROUGH_CHARS} characters) so we have something to work with.`);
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

  const title = step === 'rough' ? 'Rough notes' : step === 'ready' ? 'All set' : 'New résumé';
  const onBack =
    step === 'rough'
      ? () => {
          setError(null);
          setStep('choose');
        }
      : undefined;

  const footer =
    step === 'rough' ? (
      <Button title="✨ Turn my notes into a résumé" onPress={startFromNotes} disabled={notes.trim().length < MIN_ROUGH_CHARS} testID="rough-submit" />
    ) : step === 'ready' ? (
      <Button title="Open my résumé" onPress={openEditor} testID="open-editor" />
    ) : undefined;

  return (
    <Page title={title} onBack={onBack} footer={footer}>
      {step === 'choose' ? (
        <>
          <Animated.View entering={FadeIn.duration(300)} style={styles.intro}>
            <Text variant="title">How do you want to start?</Text>
            <Text muted>Pick whatever is easiest. You can edit everything afterwards.</Text>
          </Animated.View>
          <ErrorBanner message={error} />
          {!canCreate ? (
            <Animated.View entering={FadeInDown} style={[styles.limit, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text variant="label">{RESUME_LIMIT_MESSAGE}</Text>
              <Button title="Manage my résumés" variant="secondary" onPress={() => router.replace('/(app)/resume')} />
            </Animated.View>
          ) : null}
          <View style={styles.cards}>
            <StartOptionCard
              index={0}
              emoji="🙋"
              title="Start from my profile"
              body="We’ll fill in your name, contact, education and skills from LaunchPad. Instant."
              badge="FASTEST"
              highlight
              disabled={!canCreate}
              onPress={startFromProfile}
              testID="start-profile"
            />
            <StartOptionCard
              index={1}
              emoji="📄"
              title="Upload my résumé (PDF)"
              body="Have an old résumé? We’ll read it and rebuild it in an ATS-friendly format."
              disabled={!canCreate}
              onPress={startFromPdf}
              testID="start-pdf"
            />
            <StartOptionCard
              index={2}
              emoji="📝"
              title="I don’t have a résumé – use rough notes"
              body="Just type about your studies, jobs and projects, any style. AI writes it up for you."
              disabled={!canCreate}
              onPress={() => {
                setError(null);
                setStep('rough');
              }}
              testID="start-rough"
            />
          </View>
          <Text variant="caption" muted center>
            🔒 Uploaded PDFs are read once and never stored.
          </Text>
        </>
      ) : null}

      {step === 'rough' ? (
        <Animated.View entering={FadeInDown.duration(350)} style={styles.rough}>
          <View style={styles.intro}>
            <Text variant="title">Tell us about yourself</Text>
            <Text muted>No formatting needed. Bullet points, full sentences or Hinglish all work. We’ll never invent facts.</Text>
          </View>
          <ErrorBanner message={error} />
          <RoughNotesForm value={notes} onChange={setNotes} />
        </Animated.View>
      ) : null}

      {step === 'working' ? <AiWorking title={WORKING[source].title} steps={WORKING[source].steps} expectedMs={WORKING[source].ms} /> : null}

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
