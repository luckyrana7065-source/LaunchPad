import { Ionicons } from '@expo/vector-icons';
import type { ResumeContent } from '@contracts/resume.ts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { glide, pressTiming } from '@/components/ui/calm-motion';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { haptic } from '@/components/ui/haptics';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { i18n } from '@/i18n';
import { Text } from '@/components/ui/text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AtsRing } from './ats-ring';
import { FixButton, KeywordSheet, LinkForm } from './fix-actions';
import { fixActionKind } from './fixes';
import { formatPoints, gradeColor, gradeFor, gradeLabel, gradeSoftColor, gradeTone, groupChecks } from './grade';
import { topFixes } from './score';
import { ScoreDelta, useScoreDelta } from './score-delta';
import { ATS_READY_SCORE, type AtsCheck, type AtsEdit, type AtsFixAction, type AtsGap, type AtsReport } from './types';

/** How much the ring swells for a moment when the score passes a mark. */
const PULSE = 1.03;

export type AtsPanelProps = {
  report: AtsReport;
  /** Fixes that take the user somewhere: a section, a placeholder, an AI rewrite. */
  onFix?: (fix: AtsFixAction) => void;
  /**
   * Fixes done right here after the user taps (and picks a group or types a link).
   * Needs `content`. Without it, those fixes fall back to onFix.
   */
  onEdit?: (edit: AtsEdit) => void;
  content?: ResumeContent;
  /** The score the user last saw on this panel; the "+4" counts from it. */
  baseline?: number | null;
  /** Compact = score + top 3 tips, for the editor header. */
  compact?: boolean;
  /** Target keywords still loading: show a skeleton, never a score that will change. */
  pending?: boolean;
};

// ---------------------------------------------------------------------------
// Celebration: a small confetti burst + ring pulse + success haptic, once each
// time the score goes from below 85 to 85 or more.
// ---------------------------------------------------------------------------

const PIECES = 18;
/** Deterministic pseudo-random 0..1, so renders stay pure. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Piece({ i, color }: { i: number; color: string }) {
  const t = useSharedValue(0);
  const angle = (i / PIECES) * Math.PI * 2 + rand(i, 1) * 0.5;
  const dist = 60 + rand(i, 2) * 50;
  const dx = Math.cos(angle) * dist;
  const dy = Math.sin(angle) * dist - 20;
  const spin = (rand(i, 3) - 0.5) * 540;
  const w = 5 + rand(i, 4) * 4;
  useEffect(() => {
    t.set(withDelay(rand(i, 5) * motion.stagger * 2, withTiming(1, { duration: motion.countUp, easing: Easing.out(Easing.quad) })));
  }, [i, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.6 ? 1 : Math.max(0, 1 - (t.value - 0.6) / 0.4),
    transform: [{ translateX: dx * t.value }, { translateY: dy * t.value + 70 * t.value * t.value }, { rotate: `${spin * t.value}deg` }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.piece, { width: w, height: w * 0.5, backgroundColor: color }, style]} />;
}

/** Decorative confetti in the theme's confetti colours. Only mounted when motion is allowed. */
function Burst() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={styles.burst} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: PIECES }, (_, i) => (
        <Piece key={i} i={i} color={colors.confetti[i % colors.confetti.length]} />
      ))}
    </View>
  );
}

/**
 * Counts upward crossings of ATS_READY_SCORE. Uses the "adjust state while
 * rendering" pattern (no effect, no ref reads during render), so it works with
 * the React Compiler. The first score seen never counts as a crossing.
 */
function useReadyCrossings(score: number): number {
  const [prev, setPrev] = useState(score);
  const [count, setCount] = useState(0);
  if (score !== prev) {
    setPrev(score);
    if (prev < ATS_READY_SCORE && score >= ATS_READY_SCORE) setCount(count + 1);
  }
  return count;
}

/** Ring + celebration. */
function ScoreRing({ score, color, size }: { score: number; color: string; size: number }) {
  const reduceMotion = useReducedMotion();
  const crossings = useReadyCrossings(score);
  const scale = useSharedValue(1);
  useEffect(() => {
    if (crossings === 0) return;
    haptic.success();
    if (!reduceMotion) scale.set(withSequence(withTiming(PULSE, pressTiming), withTiming(1, glide)));
  }, [crossings, reduceMotion, scale]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {crossings > 0 && !reduceMotion ? <Burst key={crossings} /> : null}
      <Animated.View style={pulse}>
        <AtsRing score={score} color={color} size={size} thickness={Math.max(6, Math.round(size / 12))} />
      </Animated.View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** How the panel carries out a fix: in place when it can, else hands it to the editor. */
type FixHandlers = {
  onFix?: (fix: AtsFixAction) => void;
  /** Set when in-place fixes are possible. */
  edit: { onEdit: (e: AtsEdit) => void; content: ResumeContent } | null;
  openKeyword: (keyword: string) => void;
};

/** A tip's fix button, plus the inline link form when that is the fix. */
function FixSlot({ fix, label, handlers }: { fix: AtsFixAction; label: string; handlers: FixHandlers }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const kind = fixActionKind(fix);
  const { edit } = handlers;
  if (!handlers.onFix && !edit) return null;
  const press = () => {
    if (fix.kind === 'add_link' && edit) setLinkOpen((v) => !v);
    else if (fix.kind === 'add_keywords' && kind === 'add_keyword' && edit) handlers.openKeyword(fix.keywords[0]);
    else handlers.onFix?.(fix);
  };
  return (
    <>
      <View style={styles.fixRow}>
        <FixButton fix={fix} label={label} onPress={press} expanded={fix.kind === 'add_link' && edit ? linkOpen : undefined} />
      </View>
      {fix.kind === 'add_link' && edit && linkOpen ? (
        <LinkForm
          suggested={fix.suggested}
          onCancel={() => setLinkOpen(false)}
          onAdd={(e) => {
            setLinkOpen(false);
            edit.onEdit(e);
          }}
        />
      ) : null}
    </>
  );
}

function statusIcon(check: AtsCheck): { name: keyof typeof Ionicons.glyphMap; tone: 'success' | 'accent' | 'danger' } {
  if (check.passed) return { name: 'checkmark-circle', tone: 'success' };
  if (check.points > 0) return { name: 'alert-circle', tone: 'accent' };
  return { name: 'close-circle', tone: 'danger' };
}

function CheckRow({ check, handlers }: { check: AtsCheck; handlers: FixHandlers }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const icon = statusIcon(check);
  const color = icon.tone === 'success' ? colors.success : icon.tone === 'accent' ? colors.accentText : colors.danger;
  const a11y = { label: check.label, points: formatPoints(check.points), count: check.weight, tip: check.tip ?? '' };
  const actionable = !!check.fix && (!!handlers.onFix || !!handlers.edit);
  return (
    <View style={styles.checkRow}>
      <Ionicons name={icon.name} size={iconSize.md} color={color} />
      <View style={[styles.flex, styles.gapXs]}>
        <View
          style={styles.gapXs}
          accessible
          accessibilityLabel={(check.passed ? t('panel.checkPassedA11y', a11y) : t('panel.checkFailingA11y', a11y)).trim()}
        >
          <View style={styles.checkHead}>
            <Text variant="label" style={styles.flex}>
              {check.label}
            </Text>
            <Text variant="caption" muted style={styles.points}>
              {t('panel.points', { points: formatPoints(check.points), weight: check.weight })}
            </Text>
          </View>
          {check.tip ? (
            <Text variant="caption" muted>
              {check.tip}
            </Text>
          ) : null}
        </View>
        {check.fix && actionable ? <FixSlot fix={check.fix} label={check.label} handlers={handlers} /> : null}
      </View>
    </View>
  );
}

/** Placeholders the AI left ("[number]"), each with a "Fill in" that jumps to it. Not scored on their own. */
function GapsCard({ gaps, handlers }: { gaps: AtsGap[]; handlers: FixHandlers }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  if (gaps.length === 0) return null;
  const shown = gaps.slice(0, MAX_GAPS);
  return (
    <Card padding="md">
      <View style={styles.gapSm}>
        <Text variant="heading" accessibilityRole="header">
          {t('gaps.title', { count: gaps.length })}
        </Text>
        <Text variant="caption" muted>
          {t('gaps.body')}
        </Text>
      </View>
      {shown.map((g, i) => (
        <View key={`${i}-${g.placeholder}`} style={[styles.gapRow, { borderTopColor: colors.border }]}>
          <View style={[styles.flex, styles.gapXs]} accessible accessibilityLabel={t('gaps.itemA11y', { placeholder: g.placeholder, text: g.context })}>
            <View style={styles.fixRow}>
              <Chip label={g.placeholder} tone="warning" />
            </View>
            <Text variant="caption" muted numberOfLines={3}>
              {g.context}
            </Text>
          </View>
          {handlers.onFix ? <FixButton fix={g.fix} label={g.placeholder} onPress={() => handlers.onFix?.(g.fix)} /> : null}
        </View>
      ))}
      {gaps.length > shown.length ? (
        <Text variant="caption" muted>
          {t('gaps.more', { count: gaps.length - shown.length })}
        </Text>
      ) : null}
    </Card>
  );
}

function KeywordChips({ matched, missing, handlers }: { matched: string[]; missing: string[]; handlers: FixHandlers }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  if (matched.length === 0 && missing.length === 0) return null;
  return (
    <View style={styles.kwWrap}>
      {missing.length > 0 ? (
        <View style={styles.kwBlock}>
          <Text variant="overline" muted>
            {handlers.edit || handlers.onFix ? t('panel.missingTapToAdd', { n: missing.length }) : t('panel.missing', { n: missing.length })}
          </Text>
          <View style={styles.chips}>
            {missing.map((k) => (
              <Chip
                key={k}
                label={k}
                tone="accent"
                icon={<Ionicons name="add-circle-outline" size={iconSize.sm} color={colors.accentText} />}
                accessibilityLabel={t('panel.missingKeywordA11y', { keyword: k })}
                onPress={
                  handlers.edit
                    ? () => handlers.openKeyword(k)
                    : handlers.onFix
                      ? () => handlers.onFix?.({ kind: 'add_keywords', keywords: [k] })
                      : undefined
                }
                testID={`ats-keyword-${k}`}
              />
            ))}
          </View>
        </View>
      ) : null}
      {matched.length > 0 ? (
        <View style={styles.kwBlock} accessibilityLabel={t('panel.foundA11y', { keywords: matched.join(', ') })} accessible>
          <Text variant="overline" muted>
            {t('panel.found', { n: matched.length })}
          </Text>
          <View style={styles.chips}>
            {matched.map((k) => (
              <Chip key={k} label={k} tone="success" icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function GradeLabel({ report }: { report: AtsReport }) {
  const { colors } = useTheme();
  const color = gradeColor(report.grade, colors);
  return <Chip label={gradeLabel(report.grade)} tone={gradeTone(report.grade)} icon={<View style={[styles.dot, { backgroundColor: color }]} />} />;
}

function headline(report: AtsReport): string {
  if (report.grade === 'ats_ready') return i18n.t('ats:panel.headlineReady');
  return i18n.t('ats:panel.headlineGap', { count: ATS_READY_SCORE - report.score });
}

// ---------------------------------------------------------------------------
// Public components
// ---------------------------------------------------------------------------

/** The big ring with the grade and the "+4" after a fix. */
function Hero({ report, baseline }: { report: AtsReport; baseline?: number | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const delta = useScoreDelta(report.score, baseline);
  const summary = t('panel.summaryA11y', { score: report.score, grade: gradeLabel(report.grade), headline: headline(report) });
  return (
    <Card padding="md" style={styles.hero}>
      <View>
        <View accessible accessibilityRole="summary" accessibilityLabel={summary}>
          <ScoreRing score={report.score} color={gradeColor(report.grade, colors)} size={132} />
        </View>
        <ScoreDelta delta={delta} />
      </View>
      <GradeLabel report={report} />
      <Text muted center>
        {headline(report)}
      </Text>
    </Card>
  );
}

/** Score ring, grade, checks grouped by category with tips and fix buttons, keyword chips, gaps to fill. */
export function AtsPanel({ report, onFix, onEdit, content, compact, pending, baseline }: AtsPanelProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const [keyword, setKeyword] = useState<string | null>(null);
  if (pending) return <AtsPanelSkeleton compact={compact} />;
  const color = gradeColor(report.grade, colors);
  const summary = t('panel.summaryA11y', { score: report.score, grade: gradeLabel(report.grade), headline: headline(report) });
  const handlers: FixHandlers = { onFix, edit: onEdit && content ? { onEdit, content } : null, openKeyword: setKeyword };
  const sheet = content && onEdit ? (
    <KeywordSheet
      keyword={keyword}
      groups={content.skills}
      onClose={() => setKeyword(null)}
      onAdd={(e) => {
        setKeyword(null);
        onEdit(e);
      }}
    />
  ) : null;

  if (compact) {
    const fixes = topFixes(report, 3);
    return (
      <Card padding="md">
        <View style={styles.compactHead}>
          <View accessible accessibilityRole="summary" accessibilityLabel={summary}>
            <ScoreRing score={report.score} color={color} size={72} />
          </View>
          <View style={[styles.flex, styles.gapXs]}>
            <GradeLabel report={report} />
            <Text variant="caption" muted>
              {headline(report)}
            </Text>
          </View>
        </View>
        {fixes.length > 0 ? (
          <View style={styles.gapSm}>
            {fixes.map((c) => (
              <View key={c.id} style={[styles.compactFix, { borderTopColor: colors.border }]}>
                <View style={styles.flex} accessible accessibilityLabel={[c.label, c.tip].filter(Boolean).join('. ')}>
                  <Text variant="label">
                    {c.label}{' '}
                    <Text variant="caption" color={colors.accentText}>
                      {t('panel.gain', { points: formatPoints(Math.round((c.weight - c.points) * 10) / 10) })}
                    </Text>
                  </Text>
                  {c.tip ? (
                    // The whole tip: it says what to change, so cutting it off hides the advice.
                    <Text variant="caption" muted>
                      {c.tip}
                    </Text>
                  ) : null}
                </View>
                {c.fix ? <FixSlot fix={c.fix} label={c.label} handlers={handlers} /> : null}
              </View>
            ))}
          </View>
        ) : null}
        {sheet}
      </Card>
    );
  }

  const groups = groupChecks(report.checks);
  return (
    <View style={styles.gapLg}>
      <Hero report={report} baseline={baseline} />
      <GapsCard gaps={report.gaps} handlers={handlers} />
      {groups.map((g) => (
        <Card key={g.category} padding="md">
          <View style={styles.groupHead}>
            <Text variant="heading" accessibilityRole="header" style={styles.flex}>
              {g.label}
            </Text>
            <Text variant="label" muted style={styles.points}>
              {t('panel.points', { points: formatPoints(g.points), weight: g.weight })}
            </Text>
          </View>
          {g.category === 'keywords' ? <KeywordChips matched={report.matchedKeywords} missing={report.missingKeywords} handlers={handlers} /> : null}
          {g.items.map((c) => (
            <CheckRow key={c.id} check={c} handlers={handlers} />
          ))}
        </Card>
      ))}
      {sheet}
    </View>
  );
}

/** Small "ATS 87" pill for lists. */
export function AtsScoreBadge({ score }: { score: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const grade = gradeFor(score);
  const color = gradeColor(grade, colors);
  return (
    <View style={[styles.badge, { backgroundColor: gradeSoftColor(grade, colors) }]} accessible accessibilityLabel={t('panel.badgeA11y', { score, grade: gradeLabel(grade) })}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="label" color={color} style={styles.badgeText}>
        {t('panel.badge', { score })}
      </Text>
    </View>
  );
}

/** Same footprint as the panel, so nothing jumps when the score arrives. */
function AtsPanelSkeleton({ compact }: { compact?: boolean }) {
  const { t } = useTranslation('ats');
  return (
    <Card padding="md">
      <Skeleton label={t('panel.checkingA11y')}>
        <View style={compact ? styles.compactHead : styles.hero}>
          <SkeletonBlock width={compact ? 72 : 132} height={compact ? 72 : 132} round />
          <View style={[compact ? styles.flex : styles.skelHeroText, styles.gapSm]}>
            <SkeletonBlock width="45%" height={12} round />
            <SkeletonBlock width="85%" height={12} round />
          </View>
        </View>
        <SkeletonBlock width="92%" height={12} round />
        <SkeletonBlock width="70%" height={12} round />
      </Skeleton>
    </Card>
  );
}

/** Gaps listed before "and N more". */
const MAX_GAPS = 5;

const styles = StyleSheet.create({
  skelHeroText: { width: '70%', alignItems: 'center' },
  flex: { flex: 1 },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  gapLg: { gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  compactHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  compactFix: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  gapRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  points: { fontVariant: ['tabular-nums'] },
  checkRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fixRow: { flexDirection: 'row' },
  kwWrap: { gap: spacing.md },
  kwBlock: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dot: { width: spacing.sm, height: spacing.sm, borderRadius: radius.pill },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeText: { fontVariant: ['tabular-nums'] },
  piece: { position: 'absolute', borderRadius: radius.sm / 4 },
  burst: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
