import { Ionicons } from '@expo/vector-icons';
import type { ResumeRow } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ScoreBadge, scoreLevelKey } from '../components/score-badge';
import { formatEdited } from '../format';

type Props = {
  row: ResumeRow;
  index: number;
  /** The score is being worked out (no saved score yet): show a placeholder pill, not "ATS –". */
  scoring?: boolean;
  onOpen: () => void;
  onMore: () => void;
};

const THUMB = { width: 52, height: 64 };
/** About the width of an "ATS 82" pill. */
const SCORE_PILL_WIDTH = 64;

export function ResumeCard({ row, index, scoring, onOpen, onMore }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const template = t(`templates.${row.template}.label`);
  const headline = row.content.headline || row.content.contact.fullName;
  const edited = formatEdited(row.updated_at);
  const label = t(row.is_primary ? 'card.a11yPrimary' : 'card.a11y', { title: row.title, template, edited });
  const score = scoring
    ? t('score.scoringA11y')
    : row.ats_score === null
      ? t('score.notCalculatedA11y') : t('score.a11y', { score: row.ats_score, level: t(scoreLevelKey(row.ats_score)) });
  return (
    <Animated.View
      entering={FadeInDown.delay(motion.stagger * Math.min(index, 6)).duration(motion.base)}
      exiting={FadeOut.duration(motion.base)}
      layout={LinearTransition.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness)}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: row.is_primary ? colors.primary : colors.border }]}
    >
      {/* The card and its "more" button are siblings, so screen readers can reach both. */}
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${score}`}
        accessibilityHint={t('card.a11yHint')}
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.88 : 1 }]}
      >
        <View style={[styles.thumb, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="document-text" size={iconSize.lg} color={colors.primary} />
          {row.is_primary ? (
            <Animated.View entering={ZoomIn.duration(motion.base)} style={[styles.star, { backgroundColor: colors.accent }]}>
              <Ionicons name="star" size={iconSize.sm - spacing.xs} color={colors.surface} />
            </Animated.View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text variant="button" numberOfLines={2}>
            {row.title}
          </Text>
          {headline ? (
            <Text variant="caption" muted numberOfLines={2}>
              {headline}
            </Text>
          ) : null}
          <View style={styles.meta}>
            {scoring ? (
              <Animated.View exiting={FadeOut.duration(motion.fast)}>
                <SkeletonBlock width={SCORE_PILL_WIDTH} height={spacing.xl} round />
              </Animated.View>
            ) : (
              <Animated.View entering={FadeIn.duration(motion.base)}>
                <ScoreBadge score={row.ats_score} />
              </Animated.View>
            )}
            <Text variant="caption" muted>
              {template}
            </Text>
          </View>
          {edited ? (
            <Text variant="caption" muted>
              {edited}
            </Text>
          ) : null}
          {row.is_primary ? (
            <Text variant="label" color={colors.accentText}>
              {t('card.primary')}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        onPress={onMore}
        accessibilityRole="button"
        accessibilityLabel={t('card.moreA11y', { title: row.title })}
        style={({ pressed }) => [styles.more, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
        testID={`resume-more-${row.id}`}
      >
        <Ionicons name="ellipsis-horizontal" size={iconSize.md} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

/** Loading placeholder shaped like a ResumeCard. Put several inside <Skeleton>. */
export function ResumeCardSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.main}>
        <SkeletonBlock width={THUMB.width} height={THUMB.height} />
        <View style={styles.body}>
          <SkeletonBlock width="70%" height={spacing.lg} />
          <SkeletonText lines={2} lineHeight={spacing.md} />
          <SkeletonBlock width={72} height={spacing.xl} round />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg, paddingLeft: spacing.lg, paddingRight: spacing.sm, borderRadius: radius.lg, borderWidth: 1.5 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { ...THUMB, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  star: { position: 'absolute', top: -spacing.sm, right: -spacing.sm, width: 20, height: 20, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: spacing.xs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  more: { width: minTouch, height: minTouch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
