import { Ionicons } from '@expo/vector-icons';
import type { SprintMatchChange } from '@contracts/sprint';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { riseIn } from '@/components/ui/calm-motion';
import { Card } from '@/components/ui/card';
import { RichText } from '@/components/ui/rich-text';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = { change: SprintMatchChange; skill: string; testID?: string };

/**
 * What the sprint did to the person's Job Fit: the jobs that went up and by how much, or (nothing
 * up yet) what verifying the skill would do. Each job opens its details.
 */
export function MatchChangeCard({ change, skill, testID = 'sprint-match' }: Props) {
  const { t } = useTranslation('sprints');
  const { colors } = useTheme();
  const now = change.kind === 'now';
  const tint = now ? colors.success : colors.primary;
  const more = change.count - change.jobs.length;
  return (
    <Card tone="soft" style={styles.card} testID={testID}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: now ? colors.successSoft : colors.primarySoft }]}>
          <Ionicons name={now ? 'trending-up' : 'ribbon-outline'} size={iconSize.md} color={tint} />
        </View>
        <Text variant="heading" style={styles.flex} accessibilityRole="header">
          {now ? t('done.match.nowTitle') : t('done.match.ifTitle', { skill })}
        </Text>
      </View>
      <RichText inline variant="bodySmall" muted>
        {now ? t('done.match.nowBody', { skill, count: change.count }) : t('done.match.ifBody')}
      </RichText>
      <View style={styles.rows}>
        {change.jobs.map((j, i) => {
          const name = j.company ? t('done.match.job', { title: j.title, company: j.company }) : j.title;
          return (
            <Animated.View key={j.jobId} entering={riseIn(i)}>
              <Pressable
                onPress={() => router.push({ pathname: '/(app)/jobs/[id]', params: { id: j.jobId } })}
                accessibilityRole="button"
                accessibilityLabel={t(now ? 'done.match.rowA11y' : 'done.match.rowA11yIf', { job: name, before: j.before, after: j.after })}
                accessibilityHint={t('done.match.openHint')}
                style={({ pressed }) => [styles.row, { backgroundColor: colors.surface, borderColor: colors.border }, pressed ? { backgroundColor: colors.surfaceAlt } : null]}
                testID={`${testID}-${j.jobId}`}
              >
                <Text variant="bodySmall" style={styles.flex} numberOfLines={2}>
                  {name}
                </Text>
                <Text variant="bodySmall" muted>
                  {t('done.match.from', { before: j.before })}
                </Text>
                <Ionicons name="arrow-forward" size={iconSize.sm} color={colors.textMuted} />
                <Text variant="button" style={{ color: tint }}>
                  {t('done.match.to', { after: j.after })}
                </Text>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
      {more > 0 ? (
        <Text variant="caption" muted>
          {t('done.match.more', { count: more })}
        </Text>
      ) : null}
    </Card>
  );
}

const ICON = 36;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: 'center', justifyContent: 'center' },
  rows: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
