import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { CompanyMark } from '@/components/ui/company-mark';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatAddedAt, formatSalary, workModeLabel } from '../format';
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
  /** Why it's suggested ("Matches your goal · You have SQL"), on suggested jobs only. */
  why?: string;
  onPress: () => void;
  onCheck: () => void;
  onApply: () => void;
};

/**
 * One open job, laid out like the job lists people already know: the company's mark, the title in
 * blue, the company, the city, mode and pay, and when it was posted. Below it, "Check your Job Fit" (one of the
 * day's checks; once checked, the score shows instead) and Apply (opens the employer's own page).
 */
export function OpenJobRow({ job, fit, listed, index, checking, why, onPress, onCheck, onApply }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const where = [job.company_name, job.location].filter(Boolean).join(' · ');
  const facts = [job.location, workModeLabel(job.work_mode), formatSalary(job)].filter(Boolean).join(' · ');
  const posted = job.created_at ? formatAddedAt(job.created_at) : '';
  const base = fit == null
    ? t('open.rowA11yNoFit', { title: job.title, where: where || t('header.companyMissing') })
    : t('open.rowA11y', { title: job.title, where: where || t('header.companyMissing'), fit: t('badge.percent', { score: fit }) });
  const a11y = why ? `${base} ${t('suggested.whyA11y', { why })}` : base;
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
          <CompanyMark name={job.company_name} />
          <View style={styles.body}>
            <Text variant="button" color={colors.primary} numberOfLines={2}>
              {job.title}
            </Text>
            {job.company_name ? (
              <Text variant="bodySmall" numberOfLines={1}>
                {job.company_name}
              </Text>
            ) : null}
            {facts ? (
              <Text variant="caption" muted numberOfLines={2}>
                {facts}
              </Text>
            ) : null}
            {why ? (
              <View style={styles.why}>
                <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />
                <Text variant="caption" color={colors.success} numberOfLines={3} style={styles.flex}>
                  {why}
                </Text>
              </View>
            ) : null}
            {job.found_by_naukriswitch || listed || posted ? (
              <View style={styles.meta}>
                {job.found_by_naukriswitch ? (
                  <View style={styles.found}>
                    <Ionicons name="sparkles" size={iconSize.sm} color={colors.primary} />
                    <Text variant="caption" color={colors.primary} numberOfLines={1}>
                      {t('open.foundBy')}
                    </Text>
                  </View>
                ) : null}
                {listed ? <Chip label={trackerLabel(listed)} /> : null}
                {posted ? (
                  <Text variant="caption" muted>
                    {posted}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
          {fit == null ? null : <FitBadge score={fit} size="sm" />}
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
  card: { borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg },
  body: { flex: 1, gap: spacing.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  found: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  why: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginTop: spacing.xs },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: minTouch, paddingHorizontal: spacing.sm },
  divider: { width: 1 },
});
