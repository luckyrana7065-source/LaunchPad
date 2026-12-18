import { StyleSheet, type TextStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import type { TypographyVariant } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { splitPlaceholders } from '../placeholders';

/** Text with "[number]"-style placeholders highlighted so they're easy to spot and fill in. */
export function PlaceholderText({ text, variant = 'body', style }: { text: string; variant?: TypographyVariant; style?: TextStyle }) {
  const { colors, dark } = useTheme();
  const highlight = { backgroundColor: dark ? '#4A2A10' : '#FFEDD5', color: dark ? colors.accent : '#9A3412' };
  return (
    <Text variant={variant} style={style}>
      {splitPlaceholders(text).map((seg, i) =>
        seg.placeholder ? (
          <Text key={i} variant={variant} style={[styles.ph, highlight]} accessibilityLabel={`placeholder ${seg.text}, fill this in`}>
            {seg.text}
          </Text>
        ) : (
          seg.text
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({ ph: { fontWeight: '700' } });
