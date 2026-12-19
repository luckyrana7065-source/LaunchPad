import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { i18n } from '@/i18n';
import { Text } from '@/components/ui/text';
import { palette, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AtsRing } from './ats-ring';
import { formatPoints, gradeColor, gradeFor, gradeLabel, groupChecks } from './grade';
import { topFixes } from './score';
import { ATS_READY_SCORE, type AtsCheck, type AtsFixAction, type AtsReport } from './types';

export type AtsPanelProps = {
  report: AtsReport;
  onFix?: (fix: AtsFixAction) => void;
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
const CONFETTI = [palette.indigo500, palette.orange500, palette.green400, palette.indigo400, palette.orange400, '#FACC15'];
/** Deterministic pseudo-random 0..1, so renders stay pure. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Piece({ i }: { i: number }) {
  const t = useSharedValue(0);
  const angle = (i / PIECES) * Math.PI * 2 + rand(i, 1) * 0.5;
  const dist = 60 + rand(i, 2) * 50;
  const dx = Math.cos(angle) * dist;
  const dy = Math.sin(angle) * dist - 20;
  const spin = (rand(i, 3) - 0.5) * 540;
  const w = 5 + rand(i, 4) * 4;
  useEffect(() => {
    t.set(withDelay(rand(i, 5) * 100, withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) })));
  }, [i, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.6 ? 1 : Math.max(0, 1 - (t.value - 0.6) / 0.4),
    transform: [{ translateX: dx * t.value }, { translateY: dy * t.value + 70 * t.value * t.value }, { rotate: `${spin * t.value}deg` }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.piece, { width: w, height: w * 0.5, backgroundColor: CONFETTI[i % CONFETTI.length] }, style]} />;
}

function Burst() {
  return (
    <View pointerEvents="none" style={styles.burst}>
      {Array.from({ length: PIECES }, (_, i) => (
        <Piece key={i} i={i} />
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
    if (!reduceMotion) scale.set(withSequence(withSpring(1.08, { damping: 6, stiffness: 260 }), withSpring(1, { damping: 12, stiffness: 200 })));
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

function FixButton({ fix, onFix, label }: { fix: AtsFixAction; onFix: (fix: AtsFixAction) => void; label: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('panel.fixA11y', { label })}
      hitSlop={8}
      onPress={() => {
        haptic.tap();
        onFix(fix);
      }}
      style={({ pressed }) => [styles.fixBtn, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name="sparkles-outline" size={13} color={colors.primary} />
      <Text variant="caption" color={colors.primary} style={styles.bold}>
        {t('panel.fix')}
      </Text>
    </Pressable>
  );
}

function statusIcon(check: AtsCheck): { name: keyof typeof Ionicons.glyphMap; tone: 'success' | 'accent' | 'danger' } {
  if (check.passed) return { name: 'checkmark-circle', tone: 'success' };
  if (check.points > 0) return { name: 'alert-circle', tone: 'accent' };
  return { name: 'close-circle', tone: 'danger' };
}

function CheckRow({ check, onFix }: { check: AtsCheck; onFix?: (fix: AtsFixAction) => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const icon = statusIcon(check);
  const color = icon.tone === 'success' ? colors.success : icon.tone === 'accent' ? colors.accent : colors.danger;
  const a11y = { label: check.label, points: formatPoints(check.points), weight: check.weight, tip: check.tip ?? '' };
  return (
    <View
      style={styles.checkRow}
      accessible={!(check.fix && onFix)}
      accessibilityLabel={(check.passed ? t('panel.checkPassedA11y', a11y) : t('panel.checkFailingA11y', a11y)).trim()}
    >
      <Ionicons name={icon.name} size={20} color={color} style={styles.checkIcon} />
      <View style={styles.flex}>
        <View style={styles.checkHead}>
          <Text variant="label" style={styles.flex}>
            {check.label}
          </Text>
          <Text variant="caption" muted style={styles.points}>
            {t('panel.points', { points: formatPoints(check.points), weight: check.weight })}
          </Text>
        </View>
        {check.tip ? (
          <Text variant="caption" muted style={styles.tip}>
            {check.tip}
          </Text>
        ) : null}
        {check.fix && onFix ? (
          <View style={styles.fixRow}>
            <FixButton fix={check.fix} onFix={onFix} label={check.label} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function KeywordChips({ matched, missing, onFix }: { matched: string[]; missing: string[]; onFix?: (fix: AtsFixAction) => void }) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('ats');
  if (matched.length === 0 && missing.length === 0) return null;
  const haveBg = dark ? 'rgba(52,211,153,0.14)' : 'rgba(22,163,74,0.10)';
  return (
    <View style={styles.kwWrap}>
      {missing.length > 0 ? (
        <View style={styles.kwBlock}>
          <Text variant="caption" muted style={styles.kwTitle}>
            {onFix ? t('panel.missingTapToAdd', { n: missing.length }) : t('panel.missing', { n: missing.length })}
          </Text>
          <View style={styles.chips}>
            {missing.map((k) => (
              <Pressable
                key={k}
                disabled={!onFix}
                accessibilityRole="button"
                accessibilityLabel={t('panel.missingKeywordA11y', { keyword: k })}
                onPress={() => {
                  haptic.tap();
                  onFix?.({ kind: 'add_keywords', keywords: [k] });
                }}
                style={({ pressed }) => [styles.chip, { borderColor: colors.accent, borderStyle: 'dashed', opacity: pressed ? 0.6 : 1 }]}
              >
                <Ionicons name="add-circle-outline" size={14} color={colors.accent} />
                <Text variant="caption" style={styles.bold}>
                  {k}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {matched.length > 0 ? (
        <View style={styles.kwBlock} accessibilityLabel={t('panel.foundA11y', { keywords: matched.join(', ') })} accessible>
          <Text variant="caption" muted style={styles.kwTitle}>
            {t('panel.found', { n: matched.length })}
          </Text>
          <View style={styles.chips}>
            {matched.map((k) => (
              <View key={k} style={[styles.chip, { backgroundColor: haveBg, borderColor: 'transparent' }]}>
                <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                <Text variant="caption" color={colors.success} style={styles.bold}>
                  {k}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function GradeLabel({ report, start }: { report: AtsReport; start?: boolean }) {
  const { colors } = useTheme();
  const color = gradeColor(report.grade, colors);
  return (
    <View style={[styles.gradePill, start && styles.alignStart, { backgroundColor: `${color}1F` }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="label" color={color}>
        {gradeLabel(report.grade)}
      </Text>
    </View>
  );
}

function headline(report: AtsReport): string {
  if (report.grade === 'ats_ready') return i18n.t('ats:panel.headlineReady');
  return i18n.t('ats:panel.headlineGap', { count: ATS_READY_SCORE - report.score });
}

// ---------------------------------------------------------------------------
// Public components
// ---------------------------------------------------------------------------

/** Score ring, grade, checks grouped by category with tips and Fix buttons, keyword chips. */
export function AtsPanel({ report, onFix, compact, pending }: AtsPanelProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  if (pending) return <AtsPanelSkeleton compact={compact} />;
  const color = gradeColor(report.grade, colors);
  const summary = t('panel.summaryA11y', { score: report.score, grade: gradeLabel(report.grade), headline: headline(report) });

  if (compact) {
    const fixes = topFixes(report, 3);
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.compactHead}>
          <View accessible accessibilityRole="summary" accessibilityLabel={summary}>
            <ScoreRing score={report.score} color={color} size={72} />
          </View>
          <View style={[styles.flex, styles.gapXs]}>
            <GradeLabel report={report} start />
            <Text variant="caption" muted>
              {headline(report)}
            </Text>
          </View>
        </View>
        {fixes.length > 0 ? (
          <View style={styles.gapSm}>
            {fixes.map((c) => (
              <View key={c.id} style={[styles.compactFix, { borderTopColor: colors.border }]}>
                <View style={styles.flex}>
                  <Text variant="label">
                    {c.label}{' '}
                    <Text variant="caption" color={colors.accent}>
                      {t('panel.gain', { points: formatPoints(Math.round((c.weight - c.points) * 10) / 10) })}
                    </Text>
                  </Text>
                  {c.tip ? (
                    <Text variant="caption" muted numberOfLines={2}>
                      {c.tip}
                    </Text>
                  ) : null}
                </View>
                {c.fix && onFix ? <FixButton fix={c.fix} onFix={onFix} label={c.label} /> : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  const groups = groupChecks(report.checks);
  return (
    <View style={styles.gapLg}>
      <View style={[styles.card, styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View accessible accessibilityRole="summary" accessibilityLabel={summary}>
          <ScoreRing score={report.score} color={color} size={132} />
        </View>
        <GradeLabel report={report} />
        <Text muted center>
          {headline(report)}
        </Text>
      </View>

      {groups.map((g) => (
        <View key={g.category} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.groupHead}>
            <Text variant="heading" accessibilityRole="header" style={styles.flex}>
              {g.label}
            </Text>
            <Text variant="label" muted style={styles.points}>
              {t('panel.points', { points: formatPoints(g.points), weight: g.weight })}
            </Text>
          </View>
          {g.category === 'keywords' ? <KeywordChips matched={report.matchedKeywords} missing={report.missingKeywords} onFix={onFix} /> : null}
          {g.items.map((c) => (
            <CheckRow key={c.id} check={c} onFix={onFix} />
          ))}
        </View>
      ))}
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
    <View style={[styles.badge, { backgroundColor: `${color}1F` }]} accessible accessibilityLabel={t('panel.badgeA11y', { score, grade: gradeLabel(grade) })}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="caption" color={color} style={styles.badgeText}>
        {t('panel.badge', { score })}
      </Text>
    </View>
  );
}

/** Same footprint as the compact panel, so nothing jumps when the score arrives. */
function AtsPanelSkeleton({ compact }: { compact?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const bar = (width: `${number}%`) => <View style={[styles.skelBar, { width, backgroundColor: colors.surfaceAlt }]} />;
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible
      accessibilityLabel={t('panel.checkingA11y')}
      accessibilityState={{ busy: true }}
    >
      <View style={compact ? styles.compactHead : [styles.hero, styles.gapSm]}>
        <View style={[styles.skelRing, { borderColor: colors.surfaceAlt }]} />
        <View style={[compact ? styles.flex : styles.skelHeroText, styles.gapSm]}>
          {bar('45%')}
          {bar('85%')}
        </View>
      </View>
      {bar('92%')}
      {bar('70%')}
    </View>
  );
}

const styles = StyleSheet.create({
  skelBar: { height: 12, borderRadius: radius.pill },
  skelRing: { width: 72, height: 72, borderRadius: 36, borderWidth: 8 },
  skelHeroText: { width: '70%', alignItems: 'center' },
  flex: { flex: 1 },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  gapLg: { gap: spacing.lg },
  bold: { fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  hero: { alignItems: 'center', paddingVertical: spacing.xl },
  compactHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  compactFix: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  groupHead: { flexDirection: 'row', alignItems: 'center' },
  points: { fontVariant: ['tabular-nums'] },
  checkRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  checkIcon: { marginTop: 1 },
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tip: { marginTop: 2 },
  fixRow: { flexDirection: 'row', marginTop: spacing.xs },
  fixBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, minHeight: 32 },
  kwWrap: { gap: spacing.md },
  kwBlock: { gap: spacing.xs },
  kwTitle: { textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 11 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, minHeight: 30 },
  gradePill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill },
  alignStart: { alignSelf: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeText: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  piece: { position: 'absolute', borderRadius: 2 },
  burst: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
