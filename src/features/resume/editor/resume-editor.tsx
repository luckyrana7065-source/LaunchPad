import type { ResumeRow, ResumeTemplate } from '@contracts/resume.ts';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';
import { cleanTitle, toFriendlyResumeError, updateResume } from '../api';
import { AtsPanel, locatePlaceholder, type AtsEdit, type AtsFixAction } from '../ats';
import { atsReportFor } from '../ats-score';
import { ConfirmSheet } from '../components/confirm-sheet';
import { Notice, useNotice } from '../components/notice';
import { Page } from '../components/page';
import { compactContent } from '../content';
import { RenameSheet } from '../list/rename-sheet';
import { countPlaceholders } from '../placeholders';
import { exportResumePdf } from '../render/export';
import { DragScrollProvider, useDragScroll } from './drag/drag-scroll';
import { EditorContext, type EditorContextValue, type FocusRequest } from './editor-context';
import { EditorTabs, type EditorTab } from './editor-tabs';
import { initEditorState, keyedReducer } from './keyed';
import { PreviewPane } from './preview-pane';
import { SaveIndicator } from './save-indicator';
import { SectionBody } from './section-body';
import { SectionCard } from './section-card';
import { firstIncomplete, missingSkillKeywords, SECTION_EMOJI, SECTION_IDS, sectionForFix, sectionStatus, type SectionId } from './section-status';
import { clearResumeDraft, hashSnapshot, saveResumeDraft } from '@/lib/drafts';
import { serverHash, type RestoredDraft } from './resume-draft';
import { useAiAssist } from './use-ai-assist';
import { useAutosave } from './use-autosave';
import { useTargetKeywords } from './use-target-keywords';
import { track } from '@/lib/observability';

/** `restored`: unsaved changes kept on this phone, opened in place of the server copy and saved straight away. */
type Props = { row: ResumeRow; jobId: string | null; userId?: string; restored?: RestoredDraft | null };

/** Space left above a field scrolled into view by a "Fill in" fix. */
const REVEAL_GAP = 96;

export function ResumeEditor({ row, jobId, userId, restored }: Props) {
  const { t } = useTranslation(['resume', 'drafts']);
  const [state, dispatch] = useReducer(keyedReducer, restored?.content ?? row.content, initEditorState);
  const content = state.content;
  const [template, setTemplate] = useState<ResumeTemplate>(restored?.template ?? row.template);
  const [tab, setTab] = useState<EditorTab>('edit');
  const [open, setOpen] = useState<ReadonlySet<SectionId>>(() => new Set([firstIncomplete(row.content)]));
  const [fixKeywords, setFixKeywords] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [confirmExport, setConfirmExport] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { notice, show } = useNotice();

  // Rename: the header shows the new name at once and puts the old one back if saving fails.
  const [title, setTitle] = useState(row.title);
  const savedTitle = useRef(row.title);
  const [renameOpen, setRenameOpen] = useState(false);
  const [titleSaving, setTitleSaving] = useState(false);
  const [renameError, setRenameError] = useState<{ message: string; retry?: () => void } | null>(null);

  const { scrollRef, context: dragScroll, locked: dragging, onContentSizeChange } = useDragScroll();
  const positions = useRef<Partial<Record<SectionId, number>>>({});
  const pendingScroll = useRef<SectionId | null>(null);
  const stackY = useRef(0);

  const effectiveJobId = jobId ?? row.target_job_id;
  const target = useTargetKeywords(row.target_role_id, effectiveJobId);
  // Same function as résumé creation and the list, so all three show the same score.
  const report = useMemo(() => atsReportFor(content, target.keywords), [content, target.keywords]);

  // Autosave content, template and score together, so the list always shows the latest score.
  // Without the target keywords, keep the stored score rather than save one computed without them.
  const atsScore = target.ready && !target.failed ? report.score : row.ats_score;
  const snapshot = useMemo(() => ({ content, template, ats_score: atsScore }), [content, template, atsScore]);
  // The server copy this phone's edits start from. A local draft records it, so a later open can tell
  // "only this phone changed" from "it was edited elsewhere too" (see lib/drafts).
  const base = useRef({ updatedAt: row.updated_at, hash: serverHash(row) });
  const { status, flush } = useAutosave(snapshot, (s) => updateResume(row.id, s), {
    dirty: !!restored,
    writeLocal: (s) =>
      userId
        ? saveResumeDraft(userId, row.id, {
            baseUpdatedAt: base.current.updatedAt,
            baseHash: base.current.hash,
            snapshot: { content: s.content, template: s.template },
          })
        : Promise.resolve(false),
    onSaved: (s, result, newer) => {
      base.current = { updatedAt: result.updated_at, hash: hashSnapshot(s) };
      if (userId && !newer) clearResumeDraft(userId, row.id);
    },
  });
  useEffect(() => {
    if (restored) show(t('drafts:editor.kept'));
    // Once, when the editor opens with a restored draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(
    useCallback(
      () => () => {
        flush();
      },
      [flush],
    ),
  );

  // A job opened from the jobs screens becomes this résumé's target job.
  useEffect(() => {
    if (jobId && jobId !== row.target_job_id) updateResume(row.id, { target_job_id: jobId }).catch(() => {});
  }, [jobId, row.id, row.target_job_id]);

  const ai = useAiAssist({ dispatch, roleTitle: target.job?.title ?? target.roleTitle, keywords: target.keywords });
  const missingKeywords = useMemo(
    () => missingSkillKeywords(content, [...fixKeywords, ...target.keywords]),
    [content, fixKeywords, target.keywords],
  );
  // "Fill in" asks a field to focus with its placeholder selected (see use-focus-target.ts).
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const focusSeq = useRef(0);
  const focusDone = useCallback((id: number) => setFocus((f) => (f?.id === id ? null : f)), []);
  const reveal = useCallback((input: unknown) => {
    // Scroll the field itself into view (a bullet can be far below its section's top).
    const scroll = scrollRef.current as unknown as { getInnerViewRef?: () => unknown } | null;
    const inner = scroll?.getInnerViewRef?.();
    const node = input as { measureLayout?: (rel: unknown, ok: (x: number, y: number) => void, fail: () => void) => void } | null;
    if (!inner || typeof node?.measureLayout !== 'function') return;
    try {
      node.measureLayout(inner, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - REVEAL_GAP), animated: true }), () => {});
    } catch {
      // Best effort: focusing the field still brings it on screen on most platforms.
    }
  }, [scrollRef]);
  const ctx: EditorContextValue = { dispatch, keys: state.keys, ai, missingKeywords, focus, focusDone, reveal };

  // The score the user last saw on the ATS tab, so coming back shows what their edits earned ("+4").
  const [seenScore, setSeenScore] = useState<number | null>(null);
  const changeTab = (next: EditorTab) => {
    if (tab === 'score' && next !== 'score' && target.ready) setSeenScore(report.score);
    setTab(next);
  };

  // Section y is relative to the edit stack; the stack sits below the banner and target line.
  const scrollToY = (y: number) => scrollRef.current?.scrollTo({ y: Math.max(0, stackY.current + y), animated: true });

  const goTo = (id: SectionId) => {
    setOpen((prev) => new Set(prev).add(id));
    if (tab !== 'edit') {
      pendingScroll.current = id;
      changeTab('edit');
      return;
    }
    const y = positions.current[id];
    if (y !== undefined) scrollToY(y);
  };

  const onSectionLayout = (id: SectionId, y: number) => {
    positions.current[id] = y;
    if (pendingScroll.current === id) {
      pendingScroll.current = null;
      setTimeout(() => scrollToY(y), 60);
    }
  };

  const onFix = (fix: AtsFixAction) => {
    haptic.tap();
    goTo(sectionForFix(fix));
    if (fix.kind === 'rewrite_bullets') {
      const item = fix.section === 'experience' ? content.experience[fix.index] : content.projects[fix.index];
      if (item) {
        const title = 'title' in item ? item.title : item.name;
        ai.startImprove(fix.section, fix.index, { title, company: 'company' in item ? item.company : undefined, bullets: item.bullets });
      }
    } else if (fix.kind === 'write_summary') {
      ai.startSummary(content);
    } else if (fix.kind === 'add_keywords') {
      setFixKeywords(fix.keywords);
    } else if (fix.kind === 'fill_placeholder') {
      // The text may have changed since the report: find the placeholder again.
      const at = locatePlaceholder(content, fix);
      if (at) {
        focusSeq.current += 1;
        setFocus({ field: fix.field, start: at.start, end: at.end, id: focusSeq.current });
      }
    }
  };

  // In-place fixes from the ATS panel. The user has tapped (and chosen) each one.
  const onEdit = (edit: AtsEdit) => {
    if (edit.kind === 'add_skill') dispatch({ type: 'addSkill', group: edit.group, value: edit.keyword });
    else if (edit.kind === 'add_skill_group') dispatch({ type: 'addSkillGroup', label: edit.label, items: [edit.keyword] });
    else dispatch({ type: 'addLink', label: edit.label, url: edit.url });
  };

  const toggle = (id: SectionId) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const placeholders = countPlaceholders(content);
  const doExport = async () => {
    setConfirmExport(false);
    setExporting(true);
    setError(null);
    try {
      await flush();
      const result = await exportResumePdf(compactContent(content), template);
      haptic.success();
      track('resume_exported', { result });
      show(result === 'printed' ? t('export.printed') : t('export.ready'));
    } catch {
      haptic.error();
      setError(t('export.failed'));
    } finally {
      setExporting(false);
    }
  };
  const onExport = () => (placeholders > 0 ? setConfirmExport(true) : doExport());

  const saveTitle = async (raw: string) => {
    setRenameOpen(false);
    setRenameError(null);
    let next: string;
    try {
      next = cleanTitle(raw);
    } catch {
      return; // The sheet doesn't allow an empty name.
    }
    const prev = savedTitle.current;
    if (next === prev) return setTitle(prev);
    setTitle(next);
    setTitleSaving(true);
    try {
      await updateResume(row.id, { title: next });
      savedTitle.current = next;
      haptic.success();
      show(t('editor.rename.saved'));
    } catch (err) {
      setTitle(prev);
      haptic.error();
      const retry = toFriendlyResumeError(err).retryable ? () => saveTitle(next) : undefined;
      setRenameError({ message: t('editor.rename.failed', { title: prev }), retry });
    } finally {
      setTitleSaving(false);
    }
  };

  return (
    <EditorContext.Provider value={ctx}>
      <DragScrollProvider value={dragScroll}>
        <Page
          title={title}
          onTitlePress={titleSaving ? undefined : () => setRenameOpen(true)}
          titleA11yLabel={t('editor.rename.a11y', { title })}
          titleA11yHint={t('editor.rename.hint')}
          scrollRef={scrollRef}
          onContentSizeChange={onContentSizeChange}
          scrollEnabled={!dragging}
          right={<SaveIndicator status={titleSaving ? 'saving' : status} onRetry={() => flush()} />}
          subheader={
            <EditorTabs
              value={tab}
              onChange={(next) => {
                changeTab(next);
                scrollRef.current?.scrollTo({ y: 0, animated: false });
              }}
              score={target.ready ? report.score : null}
            />
          }
          overlay={<Notice notice={notice} />}
          footer={tab === 'preview' ? <Button title={t('export.button')} onPress={onExport} loading={exporting} testID="export-pdf" /> : undefined}
        >
          <ErrorBanner message={renameError?.message ?? null} onRetry={renameError?.retry} />
          <ErrorBanner message={error} />
          {target.job ? (
            <Text variant="caption" muted>
              {target.job.company
                ? t('editor.tailoringAt', { title: target.job.title, company: target.job.company })
                : t('editor.tailoring', { title: target.job.title })}
            </Text>
          ) : target.roleTitle ? (
            <Text variant="caption" muted>
              {t('editor.targetRole', { role: target.roleTitle })}
            </Text>
          ) : null}

          {tab === 'edit' ? (
            <Animated.View
              entering={FadeIn.duration(motion.base)}
              style={styles.stack}
              onLayout={(e) => {
                stackY.current = e.nativeEvent.layout.y;
              }}
            >
              <AtsPanel report={report} onFix={onFix} onEdit={onEdit} content={content} compact pending={!target.ready} />
              {SECTION_IDS.map((id) => {
                const s = sectionStatus(content, id);
                return (
                  <SectionCard
                    key={id}
                    title={t(`sections.${id}.title`)}
                    emoji={SECTION_EMOJI[id]}
                    summary={s.summary}
                    done={s.done}
                    open={open.has(id)}
                    onToggle={() => toggle(id)}
                    onLayout={(y) => onSectionLayout(id, y)}
                    testID={`section-${id}`}
                  >
                    <SectionBody id={id} content={content} />
                  </SectionCard>
                );
              })}
              <View style={styles.tail}>
                <Text variant="caption" muted center>
                  {t('editor.autosave')}
                </Text>
              </View>
            </Animated.View>
          ) : null}

          {tab === 'score' ? (
            <Animated.View entering={FadeIn.duration(motion.base)} style={styles.stack}>
              <AtsPanel report={report} onFix={onFix} onEdit={onEdit} content={content} baseline={seenScore} pending={!target.ready} />
            </Animated.View>
          ) : null}

          {tab === 'preview' ? (
            <Animated.View entering={FadeIn.duration(motion.base)}>
              <PreviewPane content={content} template={template} onTemplate={setTemplate} />
            </Animated.View>
          ) : null}
        </Page>
        <ConfirmSheet
          visible={confirmExport}
          title={t('export.confirm.title')}
          message={t('export.confirm.body', { count: placeholders })}
          confirmLabel={t('export.confirm.confirm')}
          cancelLabel={t('export.confirm.cancel')}
          onConfirm={doExport}
          onCancel={() => setConfirmExport(false)}
        />
        {renameOpen ? <RenameSheet visible initialTitle={title} saving={false} onSave={saveTitle} onClose={() => setRenameOpen(false)} /> : null}
      </DragScrollProvider>
    </EditorContext.Provider>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  tail: { paddingVertical: spacing.lg },
});
