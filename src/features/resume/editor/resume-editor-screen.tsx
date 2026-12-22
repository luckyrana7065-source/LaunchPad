import type { ResumeRow } from '@contracts/resume.ts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/auth-provider';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { getResume, toFriendlyResumeError } from '../api';
import { clearResumeDraft } from '@/lib/drafts';
import { Page } from '../components/page';
import { DraftConflict } from './draft-conflict';
import { openResumeDraft, type OpenedDraft } from './resume-draft';
import { ResumeEditor } from './resume-editor';

function param(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s : null;
}

/** Placeholder shaped like the editor: tabs, the ATS panel and a few collapsed section cards. */
function EditorSkeleton({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <Skeleton label={label} testID="resume-editor-loading">
      <SkeletonBlock height={minTouch} />
      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <SkeletonBlock width={64} height={64} round />
          <View style={styles.flex}>
            <SkeletonText lines={2} />
          </View>
        </View>
      </View>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.card, styles.row, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <SkeletonBlock width={40} height={40} />
          <View style={styles.flex}>
            <SkeletonText lines={2} />
          </View>
        </View>
      ))}
    </Skeleton>
  );
}

/** Route screen: loads the résumé, then hands it to the editor. `?jobId=` tailors the ATS check to a job. */
export function ResumeEditorScreen() {
  const params = useLocalSearchParams<{ id: string; jobId?: string }>();
  const id = param(params.id);
  const jobId = param(params.jobId);
  const { t } = useTranslation(['resume', 'common']);
  const userId = useAuth().session?.user.id;
  const [row, setRow] = useState<ResumeRow | null>(null);
  // A local copy with unsaved changes, if this phone has one.
  const [local, setLocal] = useState<OpenedDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    getResume(id)
      .then(async (r) => {
        const opened = await openResumeDraft(userId, r).catch((): OpenedDraft => ({ decision: 'none', draft: null }));
        if (active) {
          setLocal(opened);
          setRow(r);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(toFriendlyResumeError(err).message);
      })
      .finally(() => {
        if (active) setRetrying(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt, userId]);

  if (row && row.id === id && local) {
    if (local.decision === 'conflict' && local.draft) {
      const draft = local.draft;
      return (
        <DraftConflict
          title={row.title}
          phoneSavedAt={draft.savedAt}
          savedUpdatedAt={row.updated_at}
          onKeepPhone={() => setLocal({ decision: 'apply', draft })}
          onUseSaved={() => {
            if (userId) clearResumeDraft(userId, row.id);
            setLocal({ decision: 'none', draft: null });
          }}
        />
      );
    }
    const restored = local.decision === 'apply' ? local.draft : null;
    return <ResumeEditor key={row.id} row={row} jobId={jobId} userId={userId} restored={restored} />;
  }

  const message = !id ? t('editor.notFound') : error;
  return (
    <Page title={t('editor.title')}>
      {message ? (
        <View style={styles.error}>
          <ErrorState
            title={t('editor.openError')}
            message={message}
            onRetry={
              id
                ? () => {
                    setRetrying(true);
                    setAttempt((a) => a + 1);
                  }
                : undefined
            }
            retrying={retrying}
            testID="resume-editor-error"
          />
          <Button title={t('editor.backToList')} variant="ghost" onPress={() => router.replace('/(app)/(tabs)/resume')} />
        </View>
      ) : (
        <EditorSkeleton label={t('editor.loadingA11y')} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  error: { gap: spacing.sm },
  card: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
