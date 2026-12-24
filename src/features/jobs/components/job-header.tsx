import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { i18n } from '@/i18n';
import { endOfDay } from '../dates';
import type { JobListItem } from '../types';
import { employmentLabel, formatDeadline, formatExperience, formatSalary, workModeLabel } from '../format';

type JobTitle = Pick<JobSummary, 'title' | 'company_name' | 'location'>;
type Fact = { icon: keyof typeof Ionicons.glyphMap; label: string; a11y: string };

export function jobFacts(job: JobSummary, now: Date = new Date()): Fact[] {
  const facts: Fact[] = [];
  const mode = workModeLabel(job.work_mode);
  if (mode) facts.push({ icon: job.work_mode === 'remote' ? 'home-outline' : 'business-outline', label: mode, a11y: i18n.t('jobs:header.workModeA11y', { mode }) });
  const type = job.employment_type ? employmentLabel(job.employment_type) : null;
  if (type) facts.push({ icon: 'time-outline', label: type, a11y: type });
  const salary = formatSalary(job);
  if (salary) facts.push({ icon: 'cash-outline', label: salary, a11y: i18n.t('jobs:header.salaryA11y', { salary }) });
  const exp = formatExperience(job.experience_min, job.experience_max);
  if (exp) facts.push({ icon: 'trending-up-outline', label: exp, a11y: i18n.t('jobs:header.experienceA11y', { experience: exp }) });
  const deadline = formatDeadline(job.deadline, now);
  if (deadline) {
    const closed = (endOfDay(job.deadline)?.getTime() ?? Infinity) < now.getTime();
    const applyBy = i18n.t(closed ? 'jobs:header.closed' : 'jobs:header.applyBy', { date: deadline });
    facts.push({ icon: 'calendar-outline', label: applyBy, a11y: applyBy });
  }
  return facts;
}

/** What the list knows of a job: enough for the top of its page while the rest loads. */
export const titleOf = (item: JobListItem): JobTitle => ({ title: item.title, company_name: item.company, location: item.location });

/** Title, company and location, then key facts (mode, type, salary, experience, deadline) as chips. `still`: it was on screen already. */
export function JobHeader({ job, still }: { job: JobSummary | JobTitle; still?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const where = [job.company_name, job.location].filter(Boolean).join(' · ');
  const facts = 'work_mode' in job ? jobFacts(job) : [];
  return (
    <Animated.View entering={still ? undefined : FadeInDown.duration(motion.slow)} style={styles.wrap}>
      <View style={[styles.logo, { backgroundColor: colors.primarySoft }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="heading" color={colors.primary}>
          {(job.company_name ?? job.title).trim().charAt(0).toUpperCase() || '?'}
        </Text>
      </View>
      <Text variant="title" accessibilityRole="header">
        {job.title}
      </Text>
      {where ? <Text muted>{where}</Text> : <Text muted>{t('header.companyMissing')}</Text>}
      {facts.length > 0 ? (
        <View style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} accessible accessibilityLabel={f.a11y}>
              <Chip label={f.label} icon={<Ionicons name={f.icon} size={iconSize.sm} color={colors.textMuted} />} />
            </View>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  logo: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
