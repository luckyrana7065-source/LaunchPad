import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = { names: string[]; variant: 'have' | 'learn' };

/** Green filled chips for skills the user has, outlined chips for skills to learn. */
export function SkillChips({ names, variant }: Props) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation('career');
  if (names.length === 0) return null;
  const have = variant === 'have';
  const haveBg = dark ? 'rgba(52,211,153,0.14)' : 'rgba(22,163,74,0.10)';
  return (
    <View style={styles.wrap} accessibilityLabel={t(have ? 'card.skillsHaveA11y' : 'card.skillsLearnA11y', { skills: names.join(', ') })}>
      {names.map((n) => (
        <View
          key={n}
          style={[
            styles.chip,
            have ? { backgroundColor: haveBg, borderColor: 'transparent' } : { backgroundColor: 'transparent', borderColor: colors.border, borderStyle: 'dashed' },
          ]}
        >
          <Ionicons name={have ? 'checkmark-circle' : 'add-circle-outline'} size={14} color={have ? colors.success : colors.textMuted} />
          <Text variant="caption" color={have ? colors.success : colors.text} style={styles.text}>
            {n}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1 },
  text: { fontWeight: '600' },
});
