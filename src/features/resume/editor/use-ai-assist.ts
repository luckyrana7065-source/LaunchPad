import type { ResumeContent } from '@contracts/resume.ts';
import { useEffect, useRef, useState, type Dispatch } from 'react';
import { announce } from '@/components/ui/announce';
import { haptic } from '@/components/ui/haptics';
import { i18n } from '@/i18n';
import { sendImplicitFeedback, type FeedbackTarget } from '@/features/ai-feedback/api';
import { keepAnswers } from '@/lib/kept-answers';
import type { RewriteBulletsResponse } from '@contracts/ai-api.ts';
import { AiCancelled, aiErrorMessage, rewriteBullets, writeSummaryStream } from '../ai-client';
import { compactContent } from '../content';
import type { BulletSection, EditorAction } from './reducer';
import { track } from '@/lib/observability';

export type Suggestion = { bullet: number; original: string; improved: string; why: string; decision: 'pending' | 'accepted' | 'rejected' };

export type ImproveState =
  | { section: BulletSection; index: number; status: 'loading' }
  | { section: BulletSection; index: number; status: 'error'; error: string }
  | { section: BulletSection; index: number; status: 'ready'; suggestions: Suggestion[]; feedback?: FeedbackTarget };

export type SummaryState =
  | { status: 'idle' }
  | { status: 'loading' }
  /** The summary arriving as it is written; `text` grows. */
  | { status: 'streaming'; text: string }
  | { status: 'error'; error: string }
  | { status: 'ready'; summary: string; feedback?: FeedbackTarget };

export const MIN_BULLET_CHARS = 3;

/** Pairs AI suggestions with the bullets they came from: by text first, then by position. */
export function matchSuggestions(
  sent: { bullet: number; text: string }[],
  got: { original: string; improved: string; why: string }[],
): Suggestion[] {
  const used = new Set<number>();
  return got
    .map((g, pos): Suggestion | null => {
      let k = sent.findIndex((s, i) => !used.has(i) && s.text.trim() === g.original.trim());
      if (k === -1 && pos < sent.length && !used.has(pos)) k = pos;
      if (k === -1) return null;
      used.add(k);
      return { bullet: sent[k].bullet, original: sent[k].text, improved: g.improved, why: g.why, decision: 'pending' };
    })
    .filter((s): s is Suggestion => s !== null && s.improved.trim() !== '' && s.improved.trim() !== s.original.trim());
}

/** Stopped before it was shown: the same bullets again get the same answer, not another of today's tries. */
const rewrites = keepAnswers<RewriteBulletsResponse>();

type Opts = { dispatch: Dispatch<EditorAction>; roleTitle: string | null; keywords: string[] };

/** State and actions for "✨ Improve" (bullets) and "✨ Write it for me" (summary). */
export function useAiAssist({ dispatch, roleTitle, keywords }: Opts) {
  const [improve, setImprove] = useState<ImproveState | null>(null);
  const [summary, setSummary] = useState<SummaryState>({ status: 'idle' });

  // The latest request. One stopped, or replaced by another, must not put its answer on screen later.
  const improveRun = useRef(0);

  const startImprove = async (section: BulletSection, index: number, item: { title: string; company?: string; bullets: string[] }) => {
    const run = ++improveRun.current;
    const sent = item.bullets.map((text, bullet) => ({ bullet, text: text.trim() })).filter((b) => b.text.length >= MIN_BULLET_CHARS);
    if (sent.length === 0) {
      setImprove({ section, index, status: 'error', error: i18n.t('resume:improve.noBullets') });
      return;
    }
    setImprove({ section, index, status: 'loading' });
    const bullets = sent.map((s) => s.text);
    const about = { title: item.title || (section === 'projects' ? 'Project' : 'Role'), company: item.company, targetRoleTitle: roleTitle ?? undefined, jobKeywords: keywords };
    const question = JSON.stringify([bullets, about]);
    try {
      const res = await rewrites.get(question, () => rewriteBullets(bullets, about));
      if (run !== improveRun.current) return;
      rewrites.used(question);
      const suggestions = matchSuggestions(sent, res.bullets);
      const feedback: FeedbackTarget | undefined = res.meta ? { meta: res.meta, feature: 'resume_rewrite' } : undefined;
      haptic.success();
      setImprove(
        suggestions.length
          ? { section, index, status: 'ready', suggestions, feedback }
          : { section, index, status: 'error', error: i18n.t('resume:improve.alreadyStrong') },
      );
    } catch (err) {
      if (run !== improveRun.current) return;
      haptic.error();
      setImprove({ section, index, status: 'error', error: aiErrorMessage(err) });
    }
  };

  const decide = (i: number, decision: 'accepted' | 'rejected') => {
    if (improve?.status !== 'ready') return;
    const s = improve.suggestions[i];
    if (!s || s.decision !== 'pending') return;
    if (decision === 'accepted') {
      dispatch({ type: 'setBullet', section: improve.section, index: improve.index, bullet: s.bullet, value: s.improved });
      haptic.success();
      track('ai_suggestion_applied', { kind: 'bullet' });
    }
    sendImplicitFeedback(improve.feedback, decision, s.bullet);
    const suggestions = improve.suggestions.map((x, k) => (k === i ? { ...x, decision } : x));
    setImprove(suggestions.every((x) => x.decision !== 'pending') ? null : { ...improve, suggestions });
  };

  const acceptAll = () => {
    if (improve?.status !== 'ready') return;
    for (const s of improve.suggestions) {
      if (s.decision !== 'pending') continue;
      dispatch({ type: 'setBullet', section: improve.section, index: improve.index, bullet: s.bullet, value: s.improved });
      sendImplicitFeedback(improve.feedback, 'accepted', s.bullet);
    }
    haptic.success();
    track('ai_suggestion_applied', { kind: 'bullet' });
    setImprove(null);
  };

  // The summary request in flight, so Stop (or a new request) can abort it and late answers are ignored.
  const summaryRun = useRef<AbortController | null>(null);
  const frame = useRef<number | null>(null);
  const cancelFrame = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  useEffect(
    () => () => {
      summaryRun.current?.abort();
      cancelFrame();
    },
    [],
  );

  const startSummary = async (content: ResumeContent) => {
    summaryRun.current?.abort();
    cancelFrame();
    const run = new AbortController();
    summaryRun.current = run;
    const current = () => summaryRun.current === run;
    setSummary({ status: 'loading' });
    try {
      const res = await writeSummaryStream(
        compactContent(content),
        { targetRoleTitle: roleTitle ?? undefined, jobKeywords: keywords },
        // At most one render per frame, however fast the pieces arrive.
        (text) => {
          cancelFrame();
          frame.current = requestAnimationFrame(() => {
            frame.current = null;
            if (current()) setSummary({ status: 'streaming', text });
          });
        },
        { signal: run.signal },
      );
      if (!current()) return;
      summaryRun.current = null;
      cancelFrame();
      haptic.success();
      // The text itself was never read out piece by piece; this is the one announcement.
      announce(i18n.t('resume:summary.readyA11y'));
      setSummary({ status: 'ready', summary: res.summary, feedback: res.meta ? { meta: res.meta, feature: 'resume_summary' } : undefined });
    } catch (err) {
      if (err instanceof AiCancelled || !current()) return;
      summaryRun.current = null;
      cancelFrame();
      haptic.error();
      setSummary({ status: 'error', error: aiErrorMessage(err) });
    }
  };

  /** Stop while it is being written: the request is aborted and nothing is kept. */
  const stopSummary = () => {
    summaryRun.current?.abort();
    summaryRun.current = null;
    cancelFrame();
    setSummary({ status: 'idle' });
  };

  const acceptSummary = () => {
    if (summary.status !== 'ready') return;
    dispatch({ type: 'setText', field: 'summary', value: summary.summary });
    haptic.success();
    track('ai_suggestion_applied', { kind: 'summary' });
    sendImplicitFeedback(summary.feedback, 'accepted');
    setSummary({ status: 'idle' });
  };

  /** Stop while they are being written, or close. Closing with suggestions still open counts as passing on them. */
  const closeImprove = () => {
    improveRun.current++;
    if (improve?.status === 'ready') {
      for (const s of improve.suggestions) if (s.decision === 'pending') sendImplicitFeedback(improve.feedback, 'rejected', s.bullet);
    }
    setImprove(null);
  };

  const closeSummary = () => {
    if (summary.status === 'ready') sendImplicitFeedback(summary.feedback, 'rejected');
    stopSummary();
  };

  return {
    improve,
    startImprove,
    decide,
    acceptAll,
    closeImprove,
    summary,
    startSummary,
    stopSummary,
    acceptSummary,
    closeSummary,
  };
}

export type AiAssist = ReturnType<typeof useAiAssist>;
