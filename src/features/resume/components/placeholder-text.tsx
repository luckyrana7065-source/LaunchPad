import { useTranslation } from 'react-i18next';
import { StyleSheet, type TextStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { radius, type TypographyVariant } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { splitPlaceholders } from '../placeholders';

/** Same size, heavier weight, so a highlighted placeholder stands out without changing the line height. */
const STRONG: Partial<Record<TypographyVariant, TypographyVariant>> = { body: 'button', bodySmall: 'label' };

/** Text with "[number]"-style placeholders highlighted (warning colours: needs attention) so they're easy to spot and fill in. */
export function PlaceholderText({ text, variant = 'body', style }: { text: string; variant?: TypographyVariant; style?: TextStyle }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <Text variant={variant} style={style}>
      {splitPlaceholders(text).map((seg, i) =>
        seg.placeholder ? (
          <Text
            key={i}
            variant={STRONG[variant] ?? variant}
            color={colors.warning}
            style={[styles.ph, { backgroundColor: colors.warningSoft }]}
            accessibilityLabel={t('placeholder.a11y', { text: seg.text })}
          >
            {seg.text}
          </Text>
        ) : (
          seg.text
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({ ph: { borderRadius: radius.sm } });
