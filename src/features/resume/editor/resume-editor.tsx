import { yearsOfExperience } from '@contracts/resume-text.ts';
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
import { AtsPanel, scoreResume, type AtsFixAction } from '../ats';
import { ConfirmSheet } from '../components/confirm-sheet';
import { Notice, useNotice } from '../components/notice';
import { Page } from '../components/page';
import { compactContent } from '../content';
import { RenameSheet } from '../list/rename-sheet';
import { countPlaceholders } from '../placeholders';
import { exportResumePdf } from '../render/export';
import { DragScrollProvider, useDragScroll } from './drag/drag-scroll';
import { EditorContext, type EditorContextValue } from './editor-context';
import { EditorTabs, type EditorTab } from './editor-tabs';
import { initEditorState, keyedReducer } from './keyed';
import { PreviewPane } from './preview-pane';
import { SaveIndicator } from './save-indicator';
import { SectionBody } from './section-body';
import { SectionCard } from './section-card';
import { firstIncomplete, missingSkillKeywords, SECTION_EMOJI, SECTION_IDS, sectionForFix, sectionStatus, type SectionId } from './section-status';
import { useAiAssist } from './use-ai-assist';
import { useAutosave } from './use-autosave';
import { useTargetKeywords } from './use-target-keywords';
import { track } from '@/lib/observability';

type Props = { row: ResumeRow; jobId: string | null };

export function ResumeEditor({ row, jobId }: Props) {
  const { t } = useTranslation('resume');
  const [state, dispatch] = useReducer(keyedReducer, row.content, initEditorState);
  const content = state.content;
  const [template, setTemplate] = useState<ResumeTemplate>(row.template);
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
  const years = useMemo(() => yearsOfExperience(content), [content]);
  const report = useMemo(
    () => scoreResume(content, { targetKeywords: target.keywords, yearsExperience: years }),
    [content, target.keywords, years],
  );

  // Autosave content, template and score together, so the list always shows the latest score.
  // Until the target keywords load, keep the stored score rather than save one computed without them.
  const atsScore = target.ready ? report.score : row.ats_score;
  const snapshot = useMemo(() => ({ content, template, ats_score: atsScore }), [content, template, atsScore]);
  const { status, flush } = useAutosave(snapshot, async (s) => {
    await updateResume(row.id, s);
  });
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
  const ctx: EditorContextValue = { dispatch, keys: state.keys, ai, missingKeywords };

  // Section y is relative to the edit stack; the stack sits below the banner and target line.
  const scrollToY = (y: number) => scrollRef.current?.scrollTo({ y: Math.max(0, stackY.current + y), animated: true });

  const goTo = (id: SectionId) => {
    setOpen((prev) => new Set(prev).add(id));
    if (tab !== 'edit') {
      pendingScroll.current = id;
      setTab('edit');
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
    }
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
                setTab(next);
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
              <AtsPanel report={report} onFix={onFix} compact pending={!target.ready} />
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
              <AtsPanel report={report} onFix={onFix} pending={!target.ready} />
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
