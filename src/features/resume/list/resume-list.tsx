import { Ionicons } from '@expo/vector-icons';
import type { ResumeRow } from '@contracts/resume.ts';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['resume', 'common']);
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
      accessibilityLabel={t('list.newA11y')}
      testID="resume-new-header"
    >
      <Ionicons name="add-circle" size={30} color={colors.primary} />
    </Pressable>
  );

  return (
    <Page
      title={t('list.title')}
      fallbackHref="/(app)"
      right={rows && rows.length > 0 ? newButton : null}
      overlay={<Notice notice={notice} />}
      footer={rows && rows.length > 0 ? <Button title={t('list.createNew')} onPress={() => router.push('/(app)/resume/new')} /> : undefined}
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
            {t('list.loadError')}
          </Text>
          <Text muted center>
            {loadError}
          </Text>
          <Button title={t('common:actions.retry')} variant="secondary" onPress={() => load()} />
        </View>
      ) : null}
      {rows && rows.length === 0 ? <EmptyResumes onCreate={() => router.push('/(app)/resume/new')} /> : null}
      {rows && rows.length > 0 ? (
        <>
          <Text muted>{t('list.count', { count: rows.length })}</Text>
          {rows.map((row, i) => (
            <ResumeCard key={row.id} row={row} index={i} onOpen={() => openEditor(row.id)} onMore={() => setModal({ kind: 'menu', row })} />
          ))}
        </>
      ) : null}

      <Sheet visible={modal?.kind === 'menu'} onClose={() => setModal(null)} title={target?.title}>
        <View>
          <ActionRow
            icon="create-outline"
            label={t('common:actions.edit')}
            onPress={() => {
              if (!target) return;
              setModal(null);
              openEditor(target.id);
            }}
          />
          <ActionRow icon="text-outline" label={t('list.menu.rename')} onPress={() => target && setModal({ kind: 'rename', row: target })} />
          <ActionRow
            icon="copy-outline"
            label={t('list.menu.duplicate')}
            hint={t('list.menu.duplicateHint')}
            disabled={busy}
            onPress={() => target && run(async () => void (await duplicateResume(target.id)), t('list.notices.duplicated'))}
          />
          <ActionRow
            icon={target?.is_primary ? 'star' : 'star-outline'}
            label={target?.is_primary ? t('list.menu.alreadyPrimary') : t('list.menu.makePrimary')}
            hint={t('list.menu.primaryHint')}
            disabled={busy || target?.is_primary}
            onPress={() => target && run(() => setPrimaryResume(target.id), t('list.notices.primaryUpdated'))}
          />
          <ActionRow icon="trash-outline" label={t('common:actions.delete')} danger onPress={() => target && setModal({ kind: 'delete', row: target })} testID="resume-delete" />
        </View>
      </Sheet>

      {modal?.kind === 'rename' ? (
        <RenameSheet
          key={modal.row.id}
          visible
          initialTitle={modal.row.title}
          saving={busy}
          onClose={() => setModal(null)}
          onSave={(title) => run(async () => void (await updateResume(modal.row.id, { title })), t('list.notices.renamed'))}
        />
      ) : null}

      <ConfirmSheet
        visible={modal?.kind === 'delete'}
        title={t('list.delete.title')}
        message={t('list.delete.body', { title: target?.title ?? '' })}
        confirmLabel={t('list.delete.confirm')}
        destructive
        loading={busy}
        onCancel={() => setModal(null)}
        onConfirm={() => target && run(() => deleteResume(target.id), t('list.notices.deleted'))}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
});
