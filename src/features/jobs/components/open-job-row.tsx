import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatSalary, workModeLabel } from '../format';
import { trackerLabel, type TrackerStatus } from '../types';
import { FitBadge } from './fit-badge';

type Props = {
  job: JobSummary;
  /** The person's Job Fit when they have checked it (or scanned the post), else null. */
  fit: number | null;
  /** Their status when the job is already on their list. */
  listed: TrackerStatus | null;
  index: number;
  /** This job's check is running. */
  checking: boolean;
  onPress: () => void;
  onCheck: () => void;
  onApply: () => void;
};

/**
 * One open job: title, company and city, mode and pay. Below it, "Check your Job Fit" (one of the
 * day's checks; once checked, the score shows instead) and Apply (opens the employer's own page).
 */
export function OpenJobRow({ job, fit, listed, index, checking, onPress, onCheck, onApply }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const where = [job.company_name, job.location].filter(Boolean).join(' · ');
  const facts = [workModeLabel(job.work_mode), formatSalary(job)].filter(Boolean).join(' · ');
  const a11y = fit == null
    ? t('open.rowA11yNoFit', { title: job.title, where: where || t('header.companyMissing') })
    : t('open.rowA11y', { title: job.title, where: where || t('header.companyMissing'), fit: t('badge.percent', { score: fit }) });
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * motion.stagger).duration(motion.slow)}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={a11y}
          accessibilityHint={t('open.rowHint')}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}
          testID={`open-job-${job.id}`}
        >
          {fit == null ? (
            <View style={[styles.tile, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="briefcase-outline" size={iconSize.lg} color={colors.primary} />
            </View>
          ) : (
            <FitBadge score={fit} />
          )}
          <View style={styles.body}>
            <Text variant="button" numberOfLines={2}>
              {job.title}
            </Text>
            {where ? (
              <Text variant="caption" muted numberOfLines={1}>
                {where}
              </Text>
            ) : null}
            {job.found_by_naukriswitch ? (
              <Text variant="caption" color={colors.primary} numberOfLines={1}>
                {t('open.foundBy')}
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
        <View style={[styles.actions, { borderTopColor: colors.border }]}>
          {fit == null ? (
            <>
              <Pressable
                onPress={onCheck}
                disabled={checking}
                accessibilityRole="button"
                accessibilityLabel={t('open.checkFitA11y', { title: job.title })}
                accessibilityHint={t('open.checkFitHint')}
                accessibilityState={{ busy: checking, disabled: checking }}
                style={({ pressed }) => [styles.action, { opacity: pressed || checking ? 0.7 : 1 }]}
                testID={`open-job-check-${job.id}`}
              >
                {checking ? <Spinner size="sm" color={colors.primary} /> : <Ionicons name="speedometer-outline" size={iconSize.sm} color={colors.primary} />}
                <Text variant="label" color={colors.primary}>
                  {t('open.checkFit')}
                </Text>
              </Pressable>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
            </>
          ) : null}
          <Pressable
            onPress={onApply}
            accessibilityRole="link"
            accessibilityLabel={t('open.applyA11y', { title: job.title })}
            accessibilityHint={t('open.applyHint')}
            style={({ pressed }) => [styles.action, { opacity: pressed ? 0.7 : 1 }]}
            testID={`open-job-apply-${job.id}`}
          >
            <Text variant="label" color={colors.primary}>
              {t('open.apply')}
            </Text>
            <Ionicons name="open-outline" size={iconSize.sm} color={colors.primary} />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg },
  body: { flex: 1, gap: spacing.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  tile: { width: 56, height: 56, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: minTouch, paddingHorizontal: spacing.sm },
  divider: { width: 1 },
});
