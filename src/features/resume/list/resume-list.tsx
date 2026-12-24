import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { BannerSlot } from '@/features/banners/banner-slot';
import { useResource } from '@/lib/store/use-resource';
import { spacing } from '@/theme/tokens';
import { deleteResume, duplicateResume, getResume, isResumeLimitError, myResumes, setPrimaryResume, toFriendlyResumeError, updateResume, type ResumeListItem } from '../api';
import { backfillAtsScores } from '../ats-score';
import { ActionRow } from '../components/action-row';
import { ConfirmSheet } from '../components/confirm-sheet';
import { Notice, useNotice } from '../components/notice';
import { Page } from '../components/page';
import { ResumeLimitCard } from '../components/resume-limit-card';
import { Sheet } from '../components/sheet';
import { formatEdited } from '../format';
import { loadTargetKeywords } from '../sources';
import { EmptyResumes } from './empty-resumes';
import { RenameSheet } from './rename-sheet';
import { ResumeCard, ResumeCardSkeleton } from './resume-card';

/** 'pick' chooses which résumé to delete when the limit is reached. */
type Modal = { kind: 'menu' | 'rename' | 'delete'; row: ResumeListItem } | { kind: 'pick' } | null;
type Failure = { message: string; retry?: () => void } | null;

function openEditor(id: string) {
  router.push({ pathname: '/(app)/resume/[id]', params: { id } });
}

export function ResumeList() {
  const { t } = useTranslation(['resume', 'common']);
  // The shared list: shown at once when Home already loaded it, refreshed when shown and old.
  const resumes = useResource(myResumes);
  const rows = resumes.data ?? null;
  const loadError = resumes.error === undefined ? null : toFriendlyResumeError(resumes.error).message;
  const [reloading, setReloading] = useState(false);
  const [actionError, setActionError] = useState<Failure>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [busy, setBusy] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const { notice, show } = useNotice();
  // `?pick=delete` (from the limit card on the start screen) opens the picker once the list is in.
  const { pick } = useLocalSearchParams<{ pick?: string }>();

  const [scoring, setScoring] = useState(false);

  // Résumés never opened in the editor may have no score yet: score them the way the editor does
  // (same target keywords) and save it quietly; saving updates the shared list. Never blocks it.
  const scoreMissing = useCallback(async (list: ResumeListItem[]) => {
    if (!list.some((r) => r.ats_score === null)) return;
    setScoring(true);
    await backfillAtsScores(list, {
      content: async (id) => (await getResume(id)).content,
      load: loadTargetKeywords,
      save: (id, ats_score) => updateResume(id, { ats_score }),
    });
    setScoring(false);
  }, []);

  const load = useCallback(async (force = false) => {
    const list = await myResumes.load({ force }).catch(() => null);
    if (list) await scoreMissing(list);
  }, [scoreMissing]);

  const reload = async () => {
    setReloading(true);
    await load(true);
    setReloading(false);
  };

  // Reload (if old) whenever the screen comes back into view, e.g. after editing.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Opened once per visit with ?pick=delete, as soon as the list has loaded.
  const [pickHandled, setPickHandled] = useState(false);
  if (pick === 'delete' && rows && !pickHandled) {
    setPickHandled(true);
    if (rows.length > 0) setModal({ kind: 'pick' });
  }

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
      if (isResumeLimitError(err)) return setLimitHit(true);
      const friendly = toFriendlyResumeError(err);
      setActionError({ message: friendly.message, retry: friendly.retryable ? () => run(fn, success) : undefined });
    } finally {
      setBusy(false);
    }
  };

  const target = modal && 'row' in modal ? modal.row : undefined;

  return (
    <Page
      title={t('list.title')}
      root
      overlay={<Notice notice={notice} />}
      // One way to start a résumé: the labelled button at the bottom (an icon in the header too was a duplicate).
      footer={rows && rows.length > 0 ? <Button title={t('list.createNew')} onPress={() => router.push('/(app)/resume/new')} testID="resume-new" /> : undefined}
    >
      <BannerSlot />
      <ErrorBanner message={actionError?.message ?? null} onRetry={actionError?.retry} />
      {limitHit && rows && rows.length > 0 ? <ResumeLimitCard onDelete={() => setModal({ kind: 'pick' })} /> : null}
      {rows === null && !loadError ? (
        <Skeleton label={t('list.loadingA11y')} testID="resume-list-loading">
          <SkeletonBlock width="80%" height={spacing.lg} />
          {[0, 1, 2].map((i) => (
            <ResumeCardSkeleton key={i} />
          ))}
        </Skeleton>
      ) : null}
      {loadError && rows === null ? (
        <ErrorState title={t('list.loadError')} message={loadError} onRetry={reload} retrying={reloading} testID="resume-list-error" />
      ) : null}
      <RefreshFailed lists={[resumes]} />
      {rows && rows.length === 0 ? <EmptyResumes onCreate={() => router.push('/(app)/resume/new')} /> : null}
      {rows && rows.length > 0 ? (
        <>
          <Text muted>{t('list.count', { count: rows.length })}</Text>
          {rows.map((row, i) => (
            <ResumeCard
              key={row.id}
              row={row}
              index={i}
              scoring={scoring && row.ats_score === null}
              onOpen={() => openEditor(row.id)}
              onMore={() => setModal({ kind: 'menu', row })}
            />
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

      <Sheet visible={modal?.kind === 'pick'} onClose={() => setModal(null)} title={t('pickDelete.title')} subtitle={t('pickDelete.subtitle')}>
        <View>
          {(rows ?? []).map((row) => (
            <ActionRow
              key={row.id}
              icon="document-text-outline"
              label={row.title}
              hint={row.is_primary ? t('pickDelete.primaryHint', { edited: formatEdited(row.updated_at) }) : formatEdited(row.updated_at)}
              onPress={() => setModal({ kind: 'delete', row })}
              testID={`pick-delete-${row.id}`}
            />
          ))}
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
        onConfirm={() =>
          target &&
          run(async () => {
            await deleteResume(target.id);
            setLimitHit(false);
          }, t('list.notices.deleted'))
        }
      />
    </Page>
  );
}
