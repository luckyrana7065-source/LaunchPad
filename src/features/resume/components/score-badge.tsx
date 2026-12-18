import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ATS_READY_SCORE } from '../ats';

/** Small "ATS 82" pill: green when ATS-ready, amber when good, red-ish when it needs work. */
export function ScoreBadge({ score }: { score: number | null }) {
  const { colors, dark } = useTheme();
  if (score === null) {
    return (
      <View style={[styles.pill, { backgroundColor: colors.surfaceAlt }]} accessibilityLabel="ATS score not calculated yet">
        <Text variant="caption" muted>
          ATS –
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
  const label = score >= ATS_READY_SCORE ? 'ATS-ready' : score >= 70 ? 'good' : 'needs work';
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]} accessibilityLabel={`ATS score ${score} out of 100, ${label}`}>
      <Text variant="caption" color={tone.fg} style={styles.text}>
        ATS {score}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: spacing.sm + 2, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  text: { fontWeight: '700' },
});
