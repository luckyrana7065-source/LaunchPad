import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatSalary, workModeLabel } from '../format';
import { trackerLabel, type TrackerStatus } from '../types';
import { FitBadge } from './fit-badge';

type Props = {
  job: JobSummary;
  /** The person's Job Fit, or null before their résumé or skills are known. */
  fit: number | null;
  /** Their status when the job is already on their list. */
  listed: TrackerStatus | null;
  index: number;
  onPress: () => void;
  onApply: () => void;
};

/** One open job: the person's fit, title, company and city, mode and pay, and Apply (opens the employer's own page). */
export function OpenJobRow({ job, fit, listed, index, onPress, onApply }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const where = [job.company_name, job.location].filter(Boolean).join(' · ');
  const facts = [workModeLabel(job.work_mode), formatSalary(job)].filter(Boolean).join(' · ');
  const fitText = fit == null ? t('badge.noScore') : t('badge.percent', { score: fit });
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * motion.stagger).duration(motion.slow)}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={t('open.rowA11y', { title: job.title, where: where || t('header.companyMissing'), fit: fitText })}
          accessibilityHint={t('open.rowHint')}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}
          testID={`open-job-${job.id}`}
        >
          <FitBadge score={fit} />
          <View style={styles.body}>
            <Text variant="button" numberOfLines={2}>
              {job.title}
            </Text>
            {where ? (
              <Text variant="caption" muted numberOfLines={1}>
                {where}
              </Text>
            ) : null}
            {facts ? (
              <Text variant="caption" muted numberOfLines={1}>
                {facts}
              </Text>
            ) : null}
            {listed ? (
              <View style={styles.meta}>
                <Chip label={trackerLabel(listed)} />
              </View>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
        </Pressable>
        <Pressable
          onPress={onApply}
          accessibilityRole="link"
          accessibilityLabel={t('open.applyA11y', { title: job.title })}
          accessibilityHint={t('open.applyHint')}
          style={({ pressed }) => [styles.apply, { borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
          testID={`open-job-apply-${job.id}`}
        >
          <Text variant="label" color={colors.primary}>
            {t('open.apply')}
          </Text>
          <Ionicons name="open-outline" size={iconSize.sm} color={colors.primary} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg },
  body: { flex: 1, gap: spacing.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  apply: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: minTouch, borderTopWidth: 1 },
});
