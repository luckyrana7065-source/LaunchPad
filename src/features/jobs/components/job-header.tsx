import { Ionicons } from '@expo/vector-icons';
import type { JobSummary } from '@contracts/job';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { EMPLOYMENT_LABELS, formatDeadline, formatExperience, formatSalary, WORK_MODE_LABELS } from '../format';

type Fact = { icon: keyof typeof Ionicons.glyphMap; label: string; a11y: string };

export function jobFacts(job: JobSummary): Fact[] {
  const facts: Fact[] = [];
  const mode = WORK_MODE_LABELS[job.work_mode];
  if (mode) facts.push({ icon: job.work_mode === 'remote' ? 'home-outline' : 'business-outline', label: mode, a11y: `Work mode: ${mode}` });
  const type = job.employment_type ? EMPLOYMENT_LABELS[job.employment_type] : null;
  if (type) facts.push({ icon: 'time-outline', label: type, a11y: type });
  const salary = formatSalary(job);
  if (salary) facts.push({ icon: 'cash-outline', label: salary, a11y: `Salary: ${salary}` });
  const exp = formatExperience(job.experience_min, job.experience_max);
  if (exp) facts.push({ icon: 'trending-up-outline', label: exp, a11y: `Experience: ${exp}` });
  const deadline = formatDeadline(job.deadline);
  if (deadline) facts.push({ icon: 'calendar-outline', label: `Apply by ${deadline}`, a11y: `Apply by ${deadline}` });
  return facts;
}

/** Title, company and location, then key facts (mode, type, salary, experience, deadline) as chips. */
export function JobHeader({ job }: { job: JobSummary }) {
  const { colors } = useTheme();
  const where = [job.company_name, job.location].filter(Boolean).join(' · ');
  const facts = jobFacts(job);
  return (
    <Animated.View entering={FadeInDown.duration(380)} style={styles.wrap}>
      <View style={[styles.logo, { backgroundColor: colors.primarySoft }]}>
        <Text variant="heading" color={colors.primary}>
          {(job.company_name ?? job.title).trim().charAt(0).toUpperCase() || '?'}
        </Text>
      </View>
      <Text variant="title" accessibilityRole="header">
        {job.title}
      </Text>
      {where ? <Text muted>{where}</Text> : <Text muted>Company not shown in the post</Text>}
      {facts.length > 0 ? (
        <View style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} style={[styles.fact, { backgroundColor: colors.surfaceAlt }]} accessible accessibilityLabel={f.a11y}>
              <Ionicons name={f.icon} size={14} color={colors.textMuted} />
              <Text variant="caption" style={styles.factText}>
                {f.label}
              </Text>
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
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  factText: { fontWeight: '600' },
});
