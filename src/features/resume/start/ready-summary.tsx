import type { ResumeContent } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = { content: ResumeContent; warnings: string[]; source: 'profile' | 'pdf' | 'rough' };

type StatKey = 'jobs' | 'projects' | 'education' | 'skills';

function stats(c: ResumeContent): { id: StatKey; n: number }[] {
  return [
    { id: 'jobs', n: c.experience.length },
    { id: 'projects', n: c.projects.length },
    { id: 'education', n: c.education.length },
    { id: 'skills', n: c.skills.reduce((s, g) => s + g.items.length, 0) },
  ];
}

/** Friendly "here's what we found" summary shown after creating a résumé. */
export function ReadySummary({ content, warnings, source }: Props) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      <Animated.Text entering={ZoomIn.springify().damping(10)} style={styles.party} accessibilityElementsHidden importantForAccessibility="no">
        {'🎉'}
      </Animated.Text>
      <Animated.View entering={FadeInDown.delay(100).duration(400)} style={styles.head}>
        <Text variant="title" center accessibilityRole="header">
          {t('ready.title')}
        </Text>
        <Text muted center>
          {t(`ready.intro.${source}`)}
        </Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(200).duration(400)} style={styles.stats}>
        {stats(content).map((s) => (
          <View key={s.id} style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text variant="heading" color={colors.primary}>
              {s.n}
            </Text>
            <Text variant="caption" muted>
              {t(`ready.stats.${s.id}`, { count: s.n })}
            </Text>
          </View>
        ))}
      </Animated.View>
      {warnings.length > 0 ? (
        <Animated.View
          entering={FadeInDown.delay(300).duration(400)}
          style={[styles.notes, { backgroundColor: dark ? '#2A1D0E' : '#FFF7ED', borderColor: dark ? '#7C4A14' : '#FED7AA' }]}
        >
          <Text variant="label">{t('ready.checkTitle')}</Text>
          {warnings.slice(0, 8).map((w, i) => (
            <View key={i} style={styles.note}>
              <Text muted>{'•'}</Text>
              <Text style={styles.noteText}>{w}</Text>
            </View>
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl, paddingTop: spacing.lg },
  party: { fontSize: 64, lineHeight: 76, textAlign: 'center' },
  head: { gap: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  notes: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  note: { flexDirection: 'row', gap: spacing.sm },
  noteText: { flex: 1 },
});
