import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { iconSize, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { CHIP_TONE, type Tone, toneColors } from './tones';

type Props = { title: string; hint?: string; names: string[]; tone: Exclude<Tone, 'neutral'>; icon?: keyof typeof Ionicons.glyphMap };

const ICONS: Record<Props['tone'], keyof typeof Ionicons.glyphMap> = {
  match: 'checkmark-circle',
  missing: 'close-circle',
  bonus: 'add-circle',
};

/** A titled group of skill chips: green for matched, red for missing must-haves, amber for missing nice-to-haves. */
export function SkillChipGroup({ title, hint, names, tone, icon }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  if (names.length === 0) return null;
  const fg = toneColors(tone, colors).fg;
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
          <Animated.View key={n} entering={FadeIn.delay(Math.min(i, 12) * motion.stagger).duration(motion.slow)}>
            <Chip label={n} tone={CHIP_TONE[tone]} icon={<Ionicons name={icon ?? ICONS[tone]} size={iconSize.sm} color={fg} />} />
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  head: { gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
