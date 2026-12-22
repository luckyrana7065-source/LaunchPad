import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { iconSize, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { GapSkill } from '../skill-gap';

type Props = {
  skills: GapSkill[];
  /** Adds the skill to the person's list and re-checks fit. Rejects on failure. */
  onHave: (name: string) => Promise<void>;
  onLearn: (name: string) => void;
};

/**
 * "Close the gap": each missing skill with two ways forward. "I have this" adds it to the
 * person's skills (and the fit is re-checked); "Learn" opens free beginner lessons.
 */
export function SkillGapCard({ skills, onHave, onLearn }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [busy, setBusy] = useState<string | null>(null);

  async function have(name: string) {
    setBusy(name);
    try {
      await onHave(name);
    } catch {
      // The screen shows the error; the row stays so the person can try again.
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.list} testID="skill-gap">
      {skills.map((s) => (
        <Animated.View key={s.name} exiting={FadeOut.duration(motion.fast)} layout={LinearTransition.duration(motion.base)} style={[styles.row, { borderColor: colors.border }]}>
          <View style={styles.name}>
            <Text variant="label">{s.name}</Text>
            <Text variant="caption" color={s.required ? colors.danger : colors.warning}>
              {s.required ? t('detail.gapMust') : t('detail.gapNice')}
            </Text>
          </View>
          <View style={styles.actions}>
            {busy === s.name ? (
              <ActivityIndicator color={colors.primary} accessibilityLabel={t('detail.gapAdding', { skill: s.name })} />
            ) : (
              <Chip
                label={t('detail.gapHave')}
                tone="success"
                icon={<Ionicons name="checkmark" size={iconSize.sm} color={colors.success} />}
                onPress={() => have(s.name)}
                accessibilityLabel={t('detail.gapHaveA11y', { skill: s.name })}
                testID={`gap-have-${s.name}`}
              />
            )}
            <Chip
              label={t('detail.gapLearn')}
              tone="brand"
              icon={<Ionicons name="play-circle-outline" size={iconSize.sm} color={colors.primary} />}
              onPress={() => onLearn(s.name)}
              accessibilityLabel={t('detail.gapLearnA11y', { skill: s.name })}
            />
          </View>
        </Animated.View>
      ))}
      <Text variant="caption" muted>
        {t('detail.gapFootnote')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, flexWrap: 'wrap' },
  name: { flex: 1, minWidth: 120, gap: spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
