import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { type Tone, toneColors } from './tones';

type Props = { title: string; hint?: string; names: string[]; tone: Exclude<Tone, 'neutral'> };

const ICONS: Record<Props['tone'], keyof typeof Ionicons.glyphMap> = {
  match: 'checkmark-circle',
  missing: 'close-circle',
  bonus: 'add-circle',
};

/** A titled group of skill chips: green for matched, red for missing must-haves, amber for missing nice-to-haves. */
export function SkillChipGroup({ title, hint, names, tone }: Props) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('jobs');
  if (names.length === 0) return null;
  const c = toneColors(tone, colors, dark);
  return (
    <View style={styles.group} accessible accessibilityLabel={t('detail.chipsA11y', { title, skills: names.join(', ') })}>
      <View style={styles.head}>
        <Text variant="label">
          {title}{' '}
          <Text variant="label" muted>
            {`· ${names.length}`}
          </Text>
        </Text>
        {hint ? (
          <Text variant="caption" muted>
            {hint}
          </Text>
        ) : null}
      </View>
      <View style={styles.wrap}>
        {names.map((n, i) => (
          <Animated.View key={n} entering={FadeIn.delay(Math.min(i, 12) * 30).duration(250)} style={[styles.chip, { backgroundColor: c.bg, borderColor: c.border }]}>
            <Ionicons name={ICONS[tone]} size={14} color={c.fg} />
            <Text variant="caption" color={c.fg} style={styles.text}>
              {n}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  head: { gap: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1 },
  text: { fontWeight: '600' },
});
