import type { ResumeRow } from '@contracts/resume.ts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { getResume, toFriendlyResumeError } from '../api';
import { Page } from '../components/page';
import { ResumeEditor } from './resume-editor';

function param(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s : null;
}

/** Route screen: loads the résumé, then hands it to the editor. `?jobId=` tailors the ATS check to a job. */
export function ResumeEditorScreen() {
  const params = useLocalSearchParams<{ id: string; jobId?: string }>();
  const id = param(params.id);
  const jobId = param(params.jobId);
  const { colors } = useTheme();
  const [row, setRow] = useState<ResumeRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    getResume(id)
      .then((r) => {
        if (active) {
          setRow(r);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(toFriendlyResumeError(err).message);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  if (row && row.id === id) return <ResumeEditor key={row.id} row={row} jobId={jobId} />;

  const message = !id ? 'We couldn’t find that résumé.' : error;
  return (
    <Page title="Résumé">
      <View style={styles.center}>
        {message ? (
          <>
            <Text variant="heading" center>
              Couldn’t open this résumé
            </Text>
            <Text muted center>
              {message}
            </Text>
            {id ? <Button title="Try again" variant="secondary" onPress={() => setAttempt((a) => a + 1)} /> : null}
            <Button title="Back to my résumés" variant="ghost" onPress={() => router.replace('/(app)/resume')} />
          </>
        ) : (
          <ActivityIndicator color={colors.primary} accessibilityLabel="Loading résumé" />
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
});
