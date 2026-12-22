import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { normalizeContent, normalizeTemplate } from '@/features/resume/content';
import { ResumePreview } from '@/features/resume/render/resume-preview';
import { spacing } from '@/theme/tokens';
import { getAppliedResume } from './api';

type State = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; title: string; template: string | null; content: unknown };

/** The résumé exactly as linked to an application: read-only, never the live version. */
export function SentResumeScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { t } = useTranslation('jobs');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getAppliedResume(id)
      .then((r) => active && setState(r ? { status: 'ready', ...r } : { status: 'missing' }))
      .catch(() => active && setState({ status: 'error' }));
    return () => {
      active = false;
    };
  }, [id, attempt]);

  return (
    <>
      <Stack.Screen options={{ title: t('sent.title') }} />
      <Screen>
        {state.status === 'loading' ? (
          <Skeleton label={t('sent.title')}>
            <SkeletonBlock width="100%" height={480} />
          </Skeleton>
        ) : state.status === 'error' ? (
          <ErrorState
            title={t('sent.loadFailed')}
            message={t('detail.tryAgain')}
            onRetry={() => {
              setState({ status: 'loading' });
              setAttempt((n) => n + 1);
            }}
          />
        ) : state.status === 'missing' ? (
          <EmptyState title={t('sent.missingTitle')} body={t('sent.missingBody')} />
        ) : (
          <View style={styles.wrap}>
            <Text variant="heading">{state.title}</Text>
            <Text muted>{t('sent.note')}</Text>
            <ResumePreview content={normalizeContent(state.content)} template={normalizeTemplate(state.template)} />
          </View>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md } });
