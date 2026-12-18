import { Ionicons } from '@expo/vector-icons';
import type { ResumeRow } from '@contracts/resume.ts';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { deleteResume, duplicateResume, listResumes, setPrimaryResume, toFriendlyResumeError, updateResume } from '../api';
import { ActionRow } from '../components/action-row';
import { ConfirmSheet } from '../components/confirm-sheet';
import { Notice, useNotice } from '../components/notice';
import { Page } from '../components/page';
import { Sheet } from '../components/sheet';
import { EmptyResumes } from './empty-resumes';
import { RenameSheet } from './rename-sheet';
import { ResumeCard } from './resume-card';

type Modal = { kind: 'menu' | 'rename' | 'delete'; row: ResumeRow } | null;

function openEditor(id: string) {
  router.push({ pathname: '/(app)/resume/[id]', params: { id } });
}

export function ResumeList() {
  const { colors } = useTheme();
  const [rows, setRows] = useState<ResumeRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [busy, setBusy] = useState(false);
  const { notice, show } = useNotice();

  const load = useCallback(async () => {
    try {
      const list = await listResumes();
      setRows(list);
      setLoadError(null);
    } catch (err) {
      setLoadError(toFriendlyResumeError(err).message);
    }
  }, []);

  // Reload whenever the screen comes back into view (e.g. after editing).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const run = async (fn: () => Promise<void>, success: string) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      haptic.success();
      show(success);
      setModal(null);
      await load();
    } catch (err) {
      haptic.error();
      setModal(null);
      setActionError(toFriendlyResumeError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const target = modal?.row;
  const newButton = (
    <Pressable
      onPress={() => router.push('/(app)/resume/new')}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="New résumé"
      testID="resume-new-header"
    >
      <Ionicons name="add-circle" size={30} color={colors.primary} />
    </Pressable>
  );

  return (
    <Page
      title="My résumés"
      fallbackHref="/(app)"
      right={rows && rows.length > 0 ? newButton : null}
      overlay={<Notice notice={notice} />}
      footer={rows && rows.length > 0 ? <Button title="Create a new résumé" onPress={() => router.push('/(app)/resume/new')} /> : undefined}
    >
      <ErrorBanner message={actionError} />
      {rows === null && !loadError ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      {loadError && rows === null ? (
        <View style={styles.center}>
          <Text variant="heading" center>
            Couldn’t load your résumés
          </Text>
          <Text muted center>
            {loadError}
          </Text>
          <Button title="Try again" variant="secondary" onPress={() => load()} />
        </View>
      ) : null}
      {rows && rows.length === 0 ? <EmptyResumes onCreate={() => router.push('/(app)/resume/new')} /> : null}
      {rows && rows.length > 0 ? (
        <>
          <Text muted>
            {rows.length === 1 ? '1 résumé' : `${rows.length} résumés`}. Tap one to edit, or ••• for more.
          </Text>
          {rows.map((row, i) => (
            <ResumeCard key={row.id} row={row} index={i} onOpen={() => openEditor(row.id)} onMore={() => setModal({ kind: 'menu', row })} />
          ))}
        </>
      ) : null}

      <Sheet visible={modal?.kind === 'menu'} onClose={() => setModal(null)} title={target?.title}>
        <View>
          <ActionRow icon="create-outline" label="Edit"             onPress={() => {
              if (!target) return;
              setModal(null);
              openEditor(target.id);
            }}
          />
          <ActionRow icon="text-outline" label="Rename" onPress={() => target && setModal({ kind: 'rename', row: target })} />
          <ActionRow
            icon="copy-outline"
            label="Duplicate"
            hint="Tailor a copy for a different job"
            disabled={busy}
            onPress={() => target && run(async () => void (await duplicateResume(target.id)), 'Duplicated ✓')}
          />
          <ActionRow
            icon={target?.is_primary ? 'star' : 'star-outline'}
            label={target?.is_primary ? 'Already your primary résumé' : 'Make primary'}
            hint="Used when we match you to jobs"
            disabled={busy || target?.is_primary}
            onPress={() => target && run(() => setPrimaryResume(target.id), 'Primary résumé updated ★')}
          />
          <ActionRow icon="trash-outline" label="Delete" danger onPress={() => target && setModal({ kind: 'delete', row: target })} testID="resume-delete" />
        </View>
      </Sheet>

      {modal?.kind === 'rename' ? (
        <RenameSheet
          key={modal.row.id}
          visible
          initialTitle={modal.row.title}
          saving={busy}
          onClose={() => setModal(null)}
          onSave={(title) => run(async () => void (await updateResume(modal.row.id, { title })), 'Renamed ✓')}
        />
      ) : null}

      <ConfirmSheet
        visible={modal?.kind === 'delete'}
        title="Delete this résumé?"
        message={`“${target?.title ?? ''}” will be deleted for good. This can’t be undone.`}
        confirmLabel="Delete résumé"
        destructive
        loading={busy}
        onCancel={() => setModal(null)}
        onConfirm={() => target && run(() => deleteResume(target.id), 'Deleted')}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
});
