import { Ionicons } from '@expo/vector-icons';
import type { ResumeRow } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ScoreBadge } from '../components/score-badge';
import { formatEdited } from '../format';

type Props = {
  row: ResumeRow;
  index: number;
  onOpen: () => void;
  onMore: () => void;
};

export function ResumeCard({ row, index, onOpen, onMore }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const template = t(`templates.${row.template}.label`);
  const headline = row.content.headline || row.content.contact.fullName;
  const edited = formatEdited(row.updated_at);
  return (
    <Animated.View
      entering={FadeInDown.delay(60 * Math.min(index, 6)).duration(380)}
      exiting={FadeOut.duration(200)}
      layout={LinearTransition.springify().damping(18)}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={t(row.is_primary ? 'card.a11yPrimary' : 'card.a11y', { title: row.title, template, edited })}
        accessibilityHint={t('card.a11yHint')}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: row.is_primary ? colors.primary : colors.border,
            opacity: pressed ? 0.88 : 1,
            transform: [{ scale: pressed ? 0.99 : 1 }],
          },
        ]}
      >
        <View style={[styles.thumb, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="document-text" size={26} color={colors.primary} />
          {row.is_primary ? (
            <Animated.View entering={ZoomIn.springify()} style={[styles.star, { backgroundColor: colors.accent }]}>
              <Ionicons name="star" size={11} color="#fff" />
            </Animated.View>
          ) : null}
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text variant="label" style={styles.title} numberOfLines={1}>
              {row.title}
            </Text>
          </View>
          {headline ? (
            <Text variant="caption" muted numberOfLines={1}>
              {headline}
            </Text>
          ) : null}
          <View style={styles.meta}>
            <ScoreBadge score={row.ats_score} />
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
            <Text variant="caption" color={colors.accent} style={styles.primary}>
              {t('card.primary')}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={onMore}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('card.moreA11y', { title: row.title })}
          style={({ pressed }) => [styles.more, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
          testID={`resume-more-${row.id}`}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1.5 },
  thumb: { width: 52, height: 64, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  star: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { fontSize: 16, flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: 2 },
  primary: { fontWeight: '600' },
  more: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
