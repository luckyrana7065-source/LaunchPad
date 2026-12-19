import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Chip } from '@/components/ui/chip';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = { names: string[]; variant: 'have' | 'learn' };

/** Green chips for skills the user has, quiet chips for skills to learn. Read as one group by screen readers. */
export function SkillChips({ names, variant }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  if (names.length === 0) return null;
  const have = variant === 'have';
  return (
    <View style={styles.wrap} accessible accessibilityLabel={t(have ? 'card.skillsHaveA11y' : 'card.skillsLearnA11y', { skills: names.join(', ') })}>
      {names.map((n) => (
        <Chip
          key={n}
          label={n}
          tone={have ? 'success' : 'neutral'}
          icon={<Ionicons name={have ? 'checkmark-circle' : 'add-circle-outline'} size={iconSize.sm} color={have ? colors.success : colors.textMuted} />}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
