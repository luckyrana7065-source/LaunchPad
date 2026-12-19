import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ATS_READY_SCORE } from '../ats';

/** Small "ATS 82" pill: green when ATS-ready, amber when good, red-ish when it needs work. */
export function ScoreBadge({ score }: { score: number | null }) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('resume');
  if (score === null) {
    return (
      <View style={[styles.pill, { backgroundColor: colors.surfaceAlt }]} accessibilityLabel={t('score.notCalculatedA11y')}>
        <Text variant="caption" muted>
          {t('score.none')}
        </Text>
      </View>
    );
  }
  const tone =
    score >= ATS_READY_SCORE
      ? { bg: dark ? '#052e1a' : '#DCFCE7', fg: colors.success }
      : score >= 70
        ? { bg: dark ? '#3B2412' : '#FFF1E8', fg: dark ? colors.accent : '#C2410C' }
        : { bg: colors.dangerSoft, fg: colors.danger };
  const level = t(score >= ATS_READY_SCORE ? 'score.levels.ready' : score >= 70 ? 'score.levels.good' : 'score.levels.needsWork');
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]} accessibilityLabel={t('score.a11y', { score, level })}>
      <Text variant="caption" color={tone.fg} style={styles.text}>
        {t('score.value', { score })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: spacing.sm + 2, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  text: { fontWeight: '700' },
});
