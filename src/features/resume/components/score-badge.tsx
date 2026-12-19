import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ATS_READY_SCORE } from '../ats';

/** Below this an ATS score "needs work"; from here to ATS_READY_SCORE it is "good". */
const GOOD_SCORE = 70;

/** Translation key for the score's level: ready / good / needs work. */
export function scoreLevelKey(score: number) {
  return score >= ATS_READY_SCORE ? 'score.levels.ready' : score >= GOOD_SCORE ? 'score.levels.good' : 'score.levels.needsWork';
}

/** Small "ATS 82" pill: green when ATS-ready, orange when good, red when it needs work. */
export function ScoreBadge({ score }: { score: number | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  if (score === null) {
    return (
      <View style={[styles.pill, { backgroundColor: colors.surfaceAlt }]} accessible accessibilityLabel={t('score.notCalculatedA11y')}>
        <Text variant="caption" muted>
          {t('score.none')}
        </Text>
      </View>
    );
  }
  const tone =
    score >= ATS_READY_SCORE
      ? { bg: colors.successSoft, fg: colors.success }
      : score >= GOOD_SCORE
        ? { bg: colors.accentSoft, fg: colors.accentText }
        : { bg: colors.dangerSoft, fg: colors.danger };
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]} accessible accessibilityLabel={t('score.a11y', { score, level: t(scoreLevelKey(score)) })}>
      <Text variant="label" color={tone.fg}>
        {t('score.value', { score })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill, alignSelf: 'flex-start' },
});
